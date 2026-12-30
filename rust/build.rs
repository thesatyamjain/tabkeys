fn main() {
    #[cfg(windows)]
    {
        let mut res = winresource::WindowsResource::new();
        res.set_icon("../static/tabkeys.ico");
        res.set("ProductName", "TabKeys");
        res.set("CompanyName", "The Software Labs");
        res.set("FileDescription", "TabKeys — Tablet as PC Keyboard");
        res.compile().expect("failed to embed Windows icon resource");
    }
}
