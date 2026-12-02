use std::{env, path::PathBuf};

fn main() {
    let manifest_dir = PathBuf::from(env::var_os("CARGO_MANIFEST_DIR").expect("manifest dir"));
    let workspace = manifest_dir
        .join("../..")
        .canonicalize()
        .expect("workspace root");
    let default_lib_dir = workspace.join("native/build/mgba-x64-release");
    let lib_dir = env::var_os("KOTOBA_MGBA_LIB_DIR")
        .map(PathBuf::from)
        .unwrap_or(default_lib_dir);

    for library in ["kotobaboy_mgba_shim.lib", "mgba/mgba.lib"] {
        let path = lib_dir.join(library);
        if !path.is_file() {
            panic!(
                "mGBA native artifact missing: {}. Run scripts/build-mgba.ps1 first or set KOTOBA_MGBA_LIB_DIR.",
                path.display()
            );
        }
    }

    println!("cargo:rustc-link-search=native={}", lib_dir.display());
    println!(
        "cargo:rustc-link-search=native={}",
        lib_dir.join("mgba").display()
    );
    println!("cargo:rustc-link-lib=static=kotobaboy_mgba_shim");
    println!("cargo:rustc-link-lib=static=mgba");
    for library in [
        "ws2_32", "shlwapi", "user32", "gdi32", "winspool", "shell32", "ole32", "oleaut32", "uuid",
        "comdlg32", "advapi32",
    ] {
        println!("cargo:rustc-link-lib={library}");
    }
    println!("cargo:rerun-if-env-changed=KOTOBA_MGBA_LIB_DIR");
    println!(
        "cargo:rerun-if-changed={}",
        lib_dir.join("kotobaboy_mgba_shim.lib").display()
    );
    println!(
        "cargo:rerun-if-changed={}",
        lib_dir.join("mgba/mgba.lib").display()
    );
}
