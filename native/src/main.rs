use nova_native::required_java;
fn main() {
    let args: Vec<String> = std::env::args().collect();
    match args.as_slice() {
        [_, command, version] if command == "java" => match required_java(version) {
            Some(major) => println!("{major}"),
            None => { eprintln!("Versión no reconocida"); std::process::exit(2); }
        },
        _ => { eprintln!("Uso: nova-native java VERSION"); std::process::exit(2); }
    }
}
