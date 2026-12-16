//! Explicit Java Server List Ping. Public IPv4 only; no automatic discovery.
use std::{io::{self, Read, Write}, net::{Ipv4Addr, SocketAddr, TcpStream, ToSocketAddrs}, time::{Duration, Instant}};
const MAX_PACKET: usize = 256 * 1024;
fn bad() -> io::Error { io::ErrorKind::InvalidData.into() }
fn public_ipv4(ip: Ipv4Addr) -> bool {
    let [a,b,c,_] = ip.octets();
    !(a==0 || a==10 || a==127 || a>=224 || (a==100 && (64..=127).contains(&b))
        || (a==169 && b==254) || (a==172 && (16..=31).contains(&b))
        || (a==192 && (b==168 || b==0 || (b==88 && c==99)))
        || (a==198 && (b==18 || b==19 || (b==51 && c==100)))
        || (a==203 && b==0 && c==113))
}
fn valid_host(host:&str)->bool {
    host.len()<=253 && host.contains('.') && host.split('.').all(|l| {
        !l.is_empty() && l.len()<=63 && !l.starts_with('-') && !l.ends_with('-')
            && l.bytes().all(|b|b.is_ascii_alphanumeric() || b==b'-')
    }) && ![".local",".localhost",".lan",".internal",".home",".corp",".intranet",".test",".invalid",".example",".onion"].iter().any(|s|host.to_ascii_lowercase().ends_with(s))
}
fn varint(mut n:u32, out:&mut Vec<u8>) {
    loop { let b=(n&127) as u8; n>>=7; out.push(if n==0 {b} else {b|128}); if n==0 {break;} }
}
fn read_var(mut read:impl FnMut()->io::Result<u8>)->io::Result<u32> {
    let mut n=0u32;
    for shift in (0..35).step_by(7) {
        let b=read()?;
        if shift==28 && b>15 {return Err(bad());}
        n|=u32::from(b&127)<<shift;
        if b&128==0 {return Ok(n);}
    }
    Err(bad())
}
fn packet(body:&[u8])->Vec<u8> {
    let mut out=Vec::new(); varint(body.len() as u32,&mut out); out.extend_from_slice(body); out
}
fn remaining(deadline:Instant)->io::Result<Duration> {
    let left=deadline.saturating_duration_since(Instant::now());
    if left.is_zero(){Err(io::ErrorKind::TimedOut.into())}else{Ok(left)}
}
fn exact(stream:&mut TcpStream,mut buf:&mut [u8],deadline:Instant)->io::Result<()> {
    while !buf.is_empty() {
        stream.set_read_timeout(Some(remaining(deadline)?))?;
        let n=stream.read(buf)?;
        if n==0{return Err(io::ErrorKind::UnexpectedEof.into());}
        buf=&mut buf[n..];
    }
    Ok(())
}
fn frame(stream:&mut TcpStream,deadline:Instant)->io::Result<Vec<u8>> {
    let len=read_var(||{let mut b=[0];exact(stream,&mut b,deadline)?;Ok(b[0])})? as usize;
    if len==0 || len>MAX_PACKET{return Err(bad());}
    let mut body=vec![0;len];exact(stream,&mut body,deadline)?;Ok(body)
}
fn parse_status(body:&[u8])->io::Result<(String,u64,u64)> {
    let mut cursor=io::Cursor::new(body);
    let mut byte=||{let mut b=[0];cursor.read_exact(&mut b)?;Ok(b[0])};
    if read_var(&mut byte)?!=0{return Err(bad());}
    let len=read_var(&mut byte)? as usize;
    let offset=cursor.position() as usize;
    if len==0 || offset.checked_add(len)!=Some(body.len()){return Err(bad());}
    let data:serde_json::Value=serde_json::from_slice(&body[offset..]).map_err(|_|bad())?;
    let version=data["version"]["name"].as_str().ok_or_else(bad)?.chars().filter(|c|!c.is_control()).take(80).collect::<String>();
    let online=data["players"]["online"].as_u64().ok_or_else(bad)?;
    let max=data["players"]["max"].as_u64().ok_or_else(bad)?;
    if version.is_empty() || online>u32::MAX as u64 || max>u32::MAX as u64{return Err(bad());}
    Ok((version,online,max))
}
fn exchange(mut stream:TcpStream,host:&str,port:u16,deadline:Instant)->io::Result<Vec<String>> {
    let mut handshake=vec![0];varint(u32::MAX,&mut handshake);
    varint(host.len() as u32,&mut handshake);handshake.extend_from_slice(host.as_bytes());
    handshake.extend_from_slice(&port.to_be_bytes());handshake.push(1);
    let mut request=packet(&handshake);request.extend_from_slice(&packet(&[0]));
    stream.set_write_timeout(Some(remaining(deadline)?))?;stream.write_all(&request)?;
    let (version,online,max)=parse_status(&frame(&mut stream,deadline)?)?;
    // Minecraft ping/pong round-trip; only accept the exact echoed payload.
    let mut ping=vec![1];ping.extend_from_slice(&[0x4e,0x4f,0x56,0x41,0x50,0x58,0,1]);
    stream.set_write_timeout(Some(remaining(deadline)?))?;
    let started=Instant::now();stream.write_all(&packet(&ping))?;
    let pong=frame(&mut stream,deadline)?;
    if pong!=ping{return Err(bad());}
    Ok(vec![version,online.to_string(),max.to_string(),started.elapsed().as_millis().to_string()])
}
pub fn query(address:&str)->io::Result<Vec<String>> {
    let (host,port)=address.rsplit_once(':').ok_or_else(bad)?;
    let port=port.parse::<u16>().map_err(|_|bad())?;
    if port==0 || !valid_host(host){return Err(bad());}
    // Resolve once; reject mixed private/public results and connect to the validated IP.
    let resolved:Vec<_>=(host,port).to_socket_addrs()?.take(33).collect();
    if resolved.is_empty() || resolved.len()>32 || resolved.iter().any(|a|match a {SocketAddr::V4(v)=>!public_ipv4(*v.ip()),SocketAddr::V6(_)=>false}) {return Err(bad());}
    let target=resolved.into_iter().find(|a|matches!(a,SocketAddr::V4(_))).ok_or_else(bad)?;
    let deadline=Instant::now()+Duration::from_secs(5);
    let stream=TcpStream::connect_timeout(&target,remaining(deadline)?)?;
    exchange(stream,host,port,deadline)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn rejects_private_and_reserved_addresses() {
        for ip in ["127.0.0.1","10.1.2.3","192.168.0.1","169.254.169.254","100.64.0.1","198.51.100.2","203.0.113.2","224.0.0.1"] {
            assert!(!public_ipv4(ip.parse().unwrap()));
        }
        assert!(public_ipv4("8.8.8.8".parse().unwrap()));
        assert!(!valid_host("host.local"));assert!(!valid_host("https://example.com"));
        assert!(query("localhost:25565").is_err());
        assert!(query("127.0.0.1:25565").is_err());
    }
    #[test] fn status_parser_rejects_trailing_and_truncated_data() {
        let json=br#"{"version":{"name":"1.21"},"players":{"online":3,"max":20}}"#;
        let mut body=vec![0];varint(json.len() as u32,&mut body);body.extend_from_slice(json);
        assert_eq!(parse_status(&body).unwrap(),("1.21".into(),3,20));
        body.push(0);assert!(parse_status(&body).is_err());
        assert!(parse_status(&[0,127,1]).is_err());
        assert!(read_var(||Ok(255)).is_err());
    }
    #[test] fn local_fixture_round_trip() {
        let listener=std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let addr=listener.local_addr().unwrap();
        let worker=std::thread::spawn(move||{
            let (mut s,_)=listener.accept().unwrap();
            let deadline=Instant::now()+Duration::from_secs(3);
            assert_eq!(frame(&mut s,deadline).unwrap()[0],0);
            assert_eq!(frame(&mut s,deadline).unwrap(),vec![0]);
            let json=br#"{"version":{"name":"fixture"},"players":{"online":1,"max":2}}"#;
            let mut body=vec![0];varint(json.len() as u32,&mut body);body.extend_from_slice(json);
            s.write_all(&packet(&body)).unwrap();
            let ping=frame(&mut s,deadline).unwrap();s.write_all(&packet(&ping)).unwrap();
        });
        let result=exchange(TcpStream::connect(addr).unwrap(),"fixture.example",addr.port(),Instant::now()+Duration::from_secs(3)).unwrap();
        worker.join().unwrap();
        assert_eq!(&result[..3], &["fixture","1","2"]);
    }
}
