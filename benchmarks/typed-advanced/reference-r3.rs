#[path = "subject.rs"] mod subject;
use subject::{read_snapshot, LoadError};
use std::{fs,path::PathBuf,sync::atomic::{AtomicUsize,Ordering}};
static NEXT:AtomicUsize=AtomicUsize::new(0);
struct Fixture(PathBuf);
impl Fixture {fn new()->Self{let p=std::env::temp_dir().join(format!("local-agent-reference-{}-{}",std::process::id(),NEXT.fetch_add(1,Ordering::Relaxed)));fs::create_dir(&p).unwrap();Self(p)} fn snapshot(&self)->PathBuf{self.0.join("snapshot.txt")}}
impl Drop for Fixture {fn drop(&mut self){let _=fs::remove_file(self.snapshot());let _=fs::remove_dir(self.snapshot());let _=fs::remove_file(self.0.join("other.txt"));let _=fs::remove_dir(&self.0);}}
#[test] fn absent(){let f=Fixture::new();fs::write(f.0.join("other.txt"),b"other").unwrap();assert_eq!(read_snapshot(&f.0),Ok(None));assert_eq!(fs::read(f.0.join("other.txt")).unwrap(),b"other");assert_eq!(read_snapshot(&f.0.join("missing")),Ok(None));}
#[test] fn exact_contents(){for text in ["", "  hello\n", "Привет", "a\0b", "\u{feff}text"]{let f=Fixture::new();fs::write(f.snapshot(),text.as_bytes()).unwrap();fs::write(f.0.join("other.txt"),b"untouched").unwrap();assert_eq!(read_snapshot(&f.0),Ok(Some(text.to_owned())));assert_eq!(fs::read(f.snapshot()).unwrap(),text.as_bytes());assert_eq!(fs::read(f.0.join("other.txt")).unwrap(),b"untouched");}}
#[test] fn invalid_bytes(){let f=Fixture::new();fs::write(f.snapshot(),[0xff,0xfe]).unwrap();assert_eq!(read_snapshot(&f.0),Err(LoadError::InvalidUtf8));assert_eq!(fs::read(f.snapshot()).unwrap(),[0xff,0xfe]);}
#[test] fn directory_instead_of_file(){let f=Fixture::new();fs::create_dir(f.snapshot()).unwrap();assert_eq!(read_snapshot(&f.0),Err(LoadError::Io));assert!(f.snapshot().is_dir());}
