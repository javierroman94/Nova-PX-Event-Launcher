use nova_native::{required_java, benchmark};
use std::{hint::black_box, io::Read};
fn main() {
    let args: Vec<String> = std::env::args().collect();
    match args.as_slice() {
        [_, command, version] if command == "java" => match required_java(version) {
            Some(major) => println!("{major}"),
            None => { eprintln!("Versión no reconocida"); std::process::exit(2); }
        },
        [_, command] if command == "diagnose" => {
            let mut log = String::new();
            if std::io::stdin().take(1048577).read_to_string(&mut log).is_err() {
                eprintln!("Registro inválido"); std::process::exit(2);
            }
            match nova_native::diagnostics::analyze(&log) {
                Ok(items) => for item in items { println!("{}", item.advice()); },
                Err(_) => { eprintln!("Registro demasiado grande"); std::process::exit(2); }
            }
        },
        [_, command] if command == "benchmark" => {
            use sha2::{Digest, Sha256};
            let data = vec![0x5au8; 8 * 1024 * 1024];
            for _ in 0..3 { black_box(Sha256::digest(&data)); }
            let values = benchmark::samples(21, || { black_box(Sha256::digest(black_box(&data))); });
            let median = benchmark::median(&values).unwrap().as_secs_f64();
            println!("SHA256 bytes=8388608 samples=21 median_ms={:.3} throughput_MiB_s={:.2}", median*1000.0, 8.0/median.max(f64::EPSILON));
        },
        _ => { eprintln!("Uso: nova-native java VERSION | diagnose | benchmark"); std::process::exit(2); }
    }
}
