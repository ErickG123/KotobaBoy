use std::{
    collections::HashMap,
    io::{BufRead, Read, Write},
    net::{SocketAddr, TcpStream},
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration, Instant},
};

use super::{GenerateResponse, OLLAMA_TIMEOUT};

pub(super) struct RequestControl<'a> {
    pub(super) cancelled: &'a AtomicBool,
    pub(super) started: Instant,
    pub(super) kind: RequestKind,
}

#[derive(Clone, Copy)]
pub(super) enum RequestKind {
    Translation,
    Chat,
}

impl RequestControl<'_> {
    pub(super) fn check(&self) -> Result<(), String> {
        if self.cancelled.load(Ordering::Acquire) {
            return Err(match self.kind {
                RequestKind::Translation => "Tradução cancelada.",
                RequestKind::Chat => "Conversa local cancelada.",
            }
            .into());
        }
        if self.started.elapsed() >= OLLAMA_TIMEOUT {
            return Err(match self.kind {
                RequestKind::Translation => "Tempo limite de 90 s da tradução local excedido.",
                RequestKind::Chat => "Tempo limite de 90 s da conversa local excedido.",
            }
            .into());
        }
        Ok(())
    }
}

pub(super) fn post_local(
    request_body: &[u8],
    control: &RequestControl<'_>,
    endpoint: SocketAddr,
) -> Result<Vec<u8>, String> {
    control.check()?;
    let mut stream = TcpStream::connect_timeout(&endpoint, Duration::from_secs(2))
        .map_err(|_| "Servidor Ollama local indisponível em 127.0.0.1:11434.".to_owned())?;
    stream
        .set_nonblocking(true)
        .map_err(|_| "Não foi possível configurar a conexão local.".to_owned())?;
    let headers = format!(
        "POST /api/generate HTTP/1.1\r\nHost: 127.0.0.1:11434\r\nContent-Type: application/json\r\nAccept: application/x-ndjson\r\nAccept-Encoding: identity\r\nConnection: close\r\nContent-Length: {}\r\n\r\n",
        request_body.len()
    );
    write_cancellable(&mut stream, headers.as_bytes(), control)?;
    write_cancellable(&mut stream, request_body, control)?;

    let status_line = read_http_line(&mut stream, control, 4096)?
        .ok_or_else(|| "Ollama encerrou a conexão antes de responder.".to_owned())?;
    let status_line = std::str::from_utf8(&status_line)
        .map_err(|_| "Cabeçalho HTTP local inválido.".to_owned())?;
    let code = status_line
        .split_ascii_whitespace()
        .nth(1)
        .and_then(|value| value.parse::<u16>().ok())
        .ok_or_else(|| "Cabeçalho HTTP local inválido.".to_owned())?;
    let mut headers = HashMap::new();
    let mut header_bytes = status_line.len();
    loop {
        let line = read_http_line(&mut stream, control, 16 * 1024)?
            .ok_or_else(|| "Cabeçalho HTTP local incompleto.".to_owned())?;
        header_bytes = header_bytes.saturating_add(line.len());
        if header_bytes > 16 * 1024 {
            return Err("Cabeçalho HTTP local excede 16 KiB.".into());
        }
        if line.is_empty() {
            break;
        }
        let line =
            std::str::from_utf8(&line).map_err(|_| "Cabeçalho HTTP local inválido.".to_owned())?;
        if let Some((key, value)) = line.split_once(':') {
            headers.insert(
                key.trim().to_ascii_lowercase(),
                value.trim().to_ascii_lowercase(),
            );
        }
    }
    if code != 200 {
        return Err("Ollama local recusou a solicitação de tradução.".into());
    }

    let mut body = Vec::new();
    if headers
        .get("transfer-encoding")
        .is_some_and(|value| value.split(',').any(|item| item.trim() == "chunked"))
    {
        loop {
            let line = read_http_line(&mut stream, control, 128)?
                .ok_or_else(|| "Resposta em streaming do Ollama foi interrompida.".to_owned())?;
            let size_text =
                std::str::from_utf8(&line).map_err(|_| "Bloco HTTP local inválido.".to_owned())?;
            let size = size_text
                .split(';')
                .next()
                .and_then(|value| usize::from_str_radix(value.trim(), 16).ok())
                .ok_or_else(|| "Bloco HTTP local inválido.".to_owned())?;
            if size == 0 {
                let mut trailers_bytes = 0;
                loop {
                    let trailer = read_http_line(&mut stream, control, 16 * 1024)?
                        .ok_or_else(|| "Trailer HTTP local incompleto.".to_owned())?;
                    trailers_bytes += trailer.len();
                    if trailers_bytes > 16 * 1024 {
                        return Err("Trailers HTTP locais excedem 16 KiB.".into());
                    }
                    if trailer.is_empty() {
                        break;
                    }
                }
                break;
            }
            if body.len().saturating_add(size) > 2 * 1024 * 1024 {
                return Err("Resposta do Ollama excede 2 MiB.".into());
            }
            read_exact_cancellable(&mut stream, &mut body, size, control)?;
            let mut ending = [0; 2];
            read_exact_bytes(&mut stream, &mut ending, control)?;
            if ending != *b"\r\n" {
                return Err("Bloco HTTP local inválido.".into());
            }
        }
    } else if let Some(length) = headers.get("content-length") {
        let length = length
            .parse::<usize>()
            .map_err(|_| "Tamanho de resposta HTTP local inválido.".to_owned())?;
        if length > 2 * 1024 * 1024 {
            return Err("Resposta do Ollama excede 2 MiB.".into());
        }
        read_exact_cancellable(&mut stream, &mut body, length, control)?;
    } else {
        loop {
            let mut buffer = [0; 8192];
            let bytes = read_cancellable(&mut stream, &mut buffer, control)?;
            if bytes == 0 {
                break;
            }
            if body.len().saturating_add(bytes) > 2 * 1024 * 1024 {
                return Err("Resposta do Ollama excede 2 MiB.".into());
            }
            body.extend_from_slice(&buffer[..bytes]);
        }
    }
    Ok(body)
}

pub(super) fn post_local_stream(
    path: &str,
    request_body: &[u8],
    control: &RequestControl<'_>,
    endpoint: SocketAddr,
    on_body_chunk: &mut impl FnMut(&[u8]) -> Result<(), String>,
) -> Result<(), String> {
    control.check()?;
    let mut stream = TcpStream::connect_timeout(&endpoint, Duration::from_secs(2))
        .map_err(|_| "Servidor Ollama local indisponível em 127.0.0.1:11434.".to_owned())?;
    stream
        .set_nonblocking(true)
        .map_err(|_| "Não foi possível configurar a conexão local.".to_owned())?;
    let headers = format!(
        "POST {path} HTTP/1.1\r\nHost: 127.0.0.1:11434\r\nContent-Type: application/json\r\nAccept: application/x-ndjson\r\nAccept-Encoding: identity\r\nConnection: close\r\nContent-Length: {}\r\n\r\n",
        request_body.len()
    );
    write_cancellable(&mut stream, headers.as_bytes(), control)?;
    write_cancellable(&mut stream, request_body, control)?;

    let status_line = read_http_line(&mut stream, control, 4096)?
        .ok_or_else(|| "Ollama encerrou a conexão antes de responder.".to_owned())?;
    let status_line = std::str::from_utf8(&status_line)
        .map_err(|_| "Cabeçalho HTTP local inválido.".to_owned())?;
    let code = status_line
        .split_ascii_whitespace()
        .nth(1)
        .and_then(|value| value.parse::<u16>().ok())
        .ok_or_else(|| "Cabeçalho HTTP local inválido.".to_owned())?;
    let mut headers = HashMap::new();
    let mut header_bytes = status_line.len();
    loop {
        let line = read_http_line(&mut stream, control, 16 * 1024)?
            .ok_or_else(|| "Cabeçalho HTTP local incompleto.".to_owned())?;
        header_bytes = header_bytes.saturating_add(line.len());
        if header_bytes > 16 * 1024 {
            return Err("Cabeçalho HTTP local excede 16 KiB.".into());
        }
        if line.is_empty() {
            break;
        }
        let line =
            std::str::from_utf8(&line).map_err(|_| "Cabeçalho HTTP local inválido.".to_owned())?;
        if let Some((key, value)) = line.split_once(':') {
            headers.insert(
                key.trim().to_ascii_lowercase(),
                value.trim().to_ascii_lowercase(),
            );
        }
    }
    if code != 200 {
        return Err("Ollama local recusou a solicitação de conversa.".into());
    }

    let mut body_bytes = 0usize;
    if headers
        .get("transfer-encoding")
        .is_some_and(|value| value.split(',').any(|item| item.trim() == "chunked"))
    {
        loop {
            let line = read_http_line(&mut stream, control, 128)?
                .ok_or_else(|| "Resposta em streaming do Ollama foi interrompida.".to_owned())?;
            let size_text =
                std::str::from_utf8(&line).map_err(|_| "Bloco HTTP local inválido.".to_owned())?;
            let size = size_text
                .split(';')
                .next()
                .and_then(|value| usize::from_str_radix(value.trim(), 16).ok())
                .ok_or_else(|| "Bloco HTTP local inválido.".to_owned())?;
            if size == 0 {
                let mut trailers_bytes = 0usize;
                loop {
                    let trailer = read_http_line(&mut stream, control, 16 * 1024)?
                        .ok_or_else(|| "Trailer HTTP local incompleto.".to_owned())?;
                    trailers_bytes = trailers_bytes.saturating_add(trailer.len());
                    if trailers_bytes > 16 * 1024 {
                        return Err("Trailers HTTP locais excedem 16 KiB.".into());
                    }
                    if trailer.is_empty() {
                        break;
                    }
                }
                break;
            }
            body_bytes = body_bytes.saturating_add(size);
            if body_bytes > 2 * 1024 * 1024 {
                return Err("Resposta do chat local excede 2 MiB.".into());
            }
            let mut chunk = vec![0; size];
            read_exact_bytes(&mut stream, &mut chunk, control)?;
            on_body_chunk(&chunk)?;
            let mut ending = [0; 2];
            read_exact_bytes(&mut stream, &mut ending, control)?;
            if ending != *b"\r\n" {
                return Err("Bloco HTTP local inválido.".into());
            }
        }
    } else if let Some(length) = headers.get("content-length") {
        let length = length
            .parse::<usize>()
            .map_err(|_| "Tamanho de resposta HTTP local inválido.".to_owned())?;
        if length > 2 * 1024 * 1024 {
            return Err("Resposta do chat local excede 2 MiB.".into());
        }
        let mut remaining = length;
        let mut chunk = [0; 8192];
        while remaining > 0 {
            let chunk_size = remaining.min(chunk.len());
            read_exact_bytes(&mut stream, &mut chunk[..chunk_size], control)?;
            on_body_chunk(&chunk[..chunk_size])?;
            remaining -= chunk_size;
        }
    } else {
        loop {
            let mut chunk = [0; 8192];
            let bytes = read_cancellable(&mut stream, &mut chunk, control)?;
            if bytes == 0 {
                break;
            }
            body_bytes = body_bytes.saturating_add(bytes);
            if body_bytes > 2 * 1024 * 1024 {
                return Err("Resposta do chat local excede 2 MiB.".into());
            }
            on_body_chunk(&chunk[..bytes])?;
        }
    }
    Ok(())
}

fn write_cancellable(
    stream: &mut TcpStream,
    mut bytes: &[u8],
    control: &RequestControl<'_>,
) -> Result<(), String> {
    while !bytes.is_empty() {
        control.check()?;
        match stream.write(bytes) {
            Ok(0) => return Err("Conexão local encerrada durante o envio.".into()),
            Ok(written) => bytes = &bytes[written..],
            Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(10));
            }
            Err(error) if error.kind() == std::io::ErrorKind::Interrupted => {}
            Err(_) => return Err("Falha ao enviar a solicitação ao Ollama local.".into()),
        }
    }
    Ok(())
}

fn read_cancellable(
    stream: &mut TcpStream,
    buffer: &mut [u8],
    control: &RequestControl<'_>,
) -> Result<usize, String> {
    loop {
        control.check()?;
        match stream.read(buffer) {
            Ok(bytes) => return Ok(bytes),
            Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(10));
            }
            Err(error) if error.kind() == std::io::ErrorKind::Interrupted => {}
            Err(_) => return Err("Falha ao receber a resposta do Ollama local.".into()),
        }
    }
}

fn read_http_line(
    stream: &mut TcpStream,
    control: &RequestControl<'_>,
    limit: usize,
) -> Result<Option<Vec<u8>>, String> {
    let mut line = Vec::new();
    let mut byte = [0];
    loop {
        let read = read_cancellable(stream, &mut byte, control)?;
        if read == 0 {
            return if line.is_empty() {
                Ok(None)
            } else {
                Err("Resposta HTTP local incompleta.".into())
            };
        }
        if byte[0] == b'\n' {
            if line.last() == Some(&b'\r') {
                line.pop();
            }
            return Ok(Some(line));
        }
        line.push(byte[0]);
        if line.len() > limit {
            return Err("Linha HTTP local excede o limite.".into());
        }
    }
}

fn read_exact_cancellable(
    stream: &mut TcpStream,
    output: &mut Vec<u8>,
    size: usize,
    control: &RequestControl<'_>,
) -> Result<(), String> {
    let start = output.len();
    output.resize(start + size, 0);
    read_exact_bytes(stream, &mut output[start..], control)
}

fn read_exact_bytes(
    stream: &mut TcpStream,
    mut output: &mut [u8],
    control: &RequestControl<'_>,
) -> Result<(), String> {
    while !output.is_empty() {
        let read = read_cancellable(stream, output, control)?;
        if read == 0 {
            return Err("Resposta HTTP local interrompida.".into());
        }
        output = &mut output[read..];
    }
    Ok(())
}

pub(super) fn read_stream(
    mut reader: impl BufRead,
    cancelled: &AtomicBool,
) -> Result<(String, String), String> {
    let mut line = String::new();
    let mut translated = String::new();
    let mut returned_model = String::new();
    let mut done = false;
    loop {
        if cancelled.load(Ordering::Acquire) {
            return Err("Tradução cancelada.".into());
        }
        line.clear();
        let bytes = reader
            .by_ref()
            .take(64 * 1024 + 1)
            .read_line(&mut line)
            .map_err(|_| "Falha ao receber a resposta do Ollama local.".to_owned())?;
        if bytes == 0 {
            break;
        }
        if bytes > 64 * 1024 {
            return Err("Bloco de resposta do Ollama excede 64 KiB.".into());
        }
        let chunk: GenerateResponse = serde_json::from_str(line.trim())
            .map_err(|_| "Resposta em streaming do Ollama local inválida.".to_owned())?;
        returned_model = chunk.model;
        translated.push_str(&chunk.response);
        if translated.chars().count() > 20_000 {
            return Err("Ollama retornou uma tradução acima do limite.".into());
        }
        done = chunk.done;
        if done {
            break;
        }
    }
    if !done || translated.trim().is_empty() {
        return Err("Ollama retornou uma traducao vazia ou invalida.".into());
    }
    Ok((translated, returned_model))
}
