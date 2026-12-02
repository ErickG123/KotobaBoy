$ErrorActionPreference = 'Stop'
try {
    $response = Invoke-RestMethod -Method Get -Uri 'http://127.0.0.1:11434/api/tags' -TimeoutSec 3
    $models = @($response.models | ForEach-Object { $_.name })
    if ($models.Count -eq 0) { Write-Warning 'Ollama is running locally, but no model is installed.'; exit 0 }
    Write-Host '[OK] Ollama local at 127.0.0.1:11434'
    $models | ForEach-Object { Write-Host "[OK] Installed model: $_" }
} catch {
    Write-Warning 'Ollama is optional and is not reachable at 127.0.0.1:11434.'
}
