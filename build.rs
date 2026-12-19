fn main() {
    println!("cargo:rerun-if-changed=assets/EmberDesk.ico");
    println!("cargo:rerun-if-changed=assets/EmberDesk.manifest");
    winresource::WindowsResource::new()
        .set_icon("assets/EmberDesk.ico")
        .set_manifest_file("assets/EmberDesk.manifest")
        .set("ProductName", "EmberDesk")
        .set("FileDescription", "EmberDesk · Windows diagnostics")
        .compile()
        .unwrap();
}
