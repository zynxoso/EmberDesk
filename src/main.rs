#![cfg_attr(not(test), windows_subsystem = "windows")]
mod actions;
mod platform;
mod rules;
mod scan;

use serde::Deserialize;
use serde_json::{Value, json};
use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
    thread,
    time::Instant,
};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder},
    platform::windows::{WindowBuilderExtWindows, WindowExtWindows},
    window::{Icon, ResizeDirection, WindowBuilder},
};
use wry::{
    WebContext, WebViewBuilder,
    http::{Request, Response},
};

fn data_dir() -> PathBuf {
    PathBuf::from(std::env::var_os("LOCALAPPDATA").expect("Local profile required"))
        .join("EmberDesk")
}
fn icon() -> Icon {
    let mut decoder = png::Decoder::new(&include_bytes!("../assets/icon.png")[..])
        .read_info()
        .unwrap();
    let mut buf = vec![0; decoder.output_buffer_size()];
    let frame = decoder.next_frame(&mut buf).unwrap();
    Icon::from_rgba(buf, frame.width, frame.height).unwrap()
}
fn resource(path: &str) -> Response<std::borrow::Cow<'static, [u8]>> {
    let (mime, data): (&str, &[u8]) = match path {
        "/" => (
            "text/html; charset=utf-8",
            include_bytes!("../ui/index.html"),
        ),
        "/app.js" => (
            "text/javascript; charset=utf-8",
            include_bytes!("../ui/app.js"),
        ),
        "/reports.js" => (
            "text/javascript; charset=utf-8",
            include_bytes!("../ui/reports.js"),
        ),
        "/style.css" => ("text/css", include_bytes!("../ui/style.css")),
        "/pdf.js" => ("text/javascript", include_bytes!("../assets/pdf.js")),
        "/icon.png" => ("image/png", include_bytes!("../assets/icon.png")),
        "/figtree.woff2" => ("font/woff2", include_bytes!("../assets/figtree.woff2")),
        "/figtree-ext.woff2" => ("font/woff2", include_bytes!("../assets/figtree-ext.woff2")),
        _ => ("text/plain", b""),
    };
    Response::builder().header("Content-Type",mime).header("Cache-Control","no-store").header("Content-Security-Policy","default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'").body(std::borrow::Cow::Borrowed(data)).unwrap()
}

#[derive(Deserialize, Default, Debug)]
#[serde(default)]
struct RequestData {
    op: String,
    arg: String,
    data: String,
    space: u8,
    cpu: u8,
    seconds: u64,
}
#[derive(Debug)]
enum Message {
    Input(RequestData),
    Output(Value),
}
fn send(view: &wry::WebView, v: Value) {
    let _ = view.evaluate_script(&format!("window.receive({v})"));
}
fn now() -> i64 {
    time::OffsetDateTime::now_utc().unix_timestamp()
}
fn main() {
    let start = Instant::now();
    let event_loop = EventLoopBuilder::<Message>::with_user_event().build();
    let proxy = event_loop.create_proxy();
    let monitor = event_loop
        .primary_monitor()
        .map(|m| m.size().to_logical::<f64>(m.scale_factor()))
        .unwrap_or(LogicalSize::new(1366., 768.));
    let window = WindowBuilder::new()
        .with_title("EmberDesk")
        .with_window_icon(Some(icon()))
        .with_decorations(false)
        .with_undecorated_shadow(true)
        .with_inner_size(LogicalSize::new(
            1260f64.min(monitor.width - 34.),
            840f64.min(monitor.height - 90.),
        ))
        .with_min_inner_size(LogicalSize::new(560., 360.))
        .build(&event_loop)
        .unwrap();
    let mut ctx = WebContext::new(Some(data_dir().join("WebView")));
    let mut prev = None;
    platform::sample(&mut prev);
    let mut samples = Vec::new();
    let events = Arc::new(Mutex::new((0i64, Vec::<Value>::new())));
    let ipc = proxy.clone();
    let Ok(view) = WebViewBuilder::new_with_web_context(&mut ctx)
        .with_background_color((20, 20, 22, 255))
        .with_custom_protocol("ember".into(), |_, req| resource(req.uri().path()))
        .with_navigation_handler(|s| s == "http://ember.localhost/")
        .with_new_window_req_handler(|_, _| wry::NewWindowResponse::Deny)
        .with_devtools(false)
        .with_ipc_handler(move |r: Request<String>| {
            if r.body().len() <= 32_000_000
                && let Ok(data) = serde_json::from_str::<RequestData>(r.body())
                && data.arg.len() < 2000
            {
                let _ = ipc.send_event(Message::Input(data));
            }
        })
        .with_url("ember://localhost/")
        .build(&window)
    else {
        platform::alert(
            "Unable to open EmberDesk. Check the Microsoft Edge WebView2 Runtime and local profile permissions.",
            false,
        );
        return;
    };
    let epoch = scan::Epoch::default();
    let mut repairing = false;
    let gate = Arc::new(Mutex::new(()));
    event_loop.run(move |event, _, control| {

 *control=ControlFlow::Wait;
 match event{
 Event::WindowEvent{event:WindowEvent::CloseRequested,..}=>{epoch.advance();*control=ControlFlow::Exit},
 Event::UserEvent(Message::Output(v))=>{
 if v["generation"].as_u64().is_some_and(|n|!epoch.live(n)){return}
 if v.get("outcome").is_some(){repairing=false}
 send(&view,v)
 },
 Event::UserEvent(Message::Input(req))=>{
 let a=req.arg.as_str();
 let tx=proxy.clone();
 match req.op.as_str(){
 "ready"=>{send(&view,json!({"init":true,"baseline":platform::baseline(),"icons":serde_json::from_str::<Value>(include_str!("../assets/icons.json")).unwrap(),"computer":std::env::var("COMPUTERNAME").unwrap_or_default(),"elevated":platform::elevated(),"remote":platform::remote(),"version":env!("CARGO_PKG_VERSION"),"tools":actions::tools(),"repairs":actions::REPAIRS,"shell":start.elapsed().as_millis()}))},
 "sample"=>{
 let v=platform::sample(&mut prev);
 if samples.last().is_some_and(|s:&Value|v["uptime"].as_u64().unwrap_or(0).saturating_sub(s["uptime"].as_u64().unwrap_or(0))>5000){samples.clear()}
 samples.push(v.clone());if samples.len()>90{samples.remove(0);}
 send(&view,json!({"sample":v,"issues":rules::interpret("Performance",&samples,"Collected",req.cpu.clamp(50,100) as f64)}));
 },
 "scan"=>{
 let id=epoch.advance();
 let epoch=epoch.clone();let events=events.clone();let gate=gate.clone();
 thread::spawn(move||{
 let _lock=gate.lock().unwrap();
 if !epoch.live(id){return}
 let seconds=req.seconds.clamp(1,2592000);
 let last=events.lock().unwrap().0;
 let at=now();
 let sink=Arc::new(move|mut v:Value|{
 if let Some(k)=v["key"].as_str().map(str::to_owned){
 if k=="Identity"&&!v["rows"][0].is_null(){v["rows"][0]["Account"]=rules::source(v["rows"][0]["Source"].as_str().unwrap_or("")).into()}
 if k=="Events"&&matches!(v["state"].as_str(),Some("Collected"|"Unavailable"))&&v.get("reason").is_none(){
 let mut cache=events.lock().unwrap();
 let mut seen=std::collections::HashSet::new();
 let rows=v["rows"].as_array().unwrap().iter().chain(cache.1.iter()).filter(|x|x["Epoch"].as_i64().unwrap_or(0)>=at-seconds as i64&&seen.insert((x["Log"].clone(),x["Record"].clone(),x["Epoch"].clone()))).take(3000).cloned().collect::<Vec<_>>();
 cache.0=at;cache.1=rows;
 v["rows"]=rules::events(&cache.1).into();v["state"]="Collected".into();
 }
 let rows=v["rows"].as_array().unwrap();
 v["issues"]=rules::interpret(&k,rows,v["state"].as_str().unwrap_or(""),req.space.clamp(1,50) as f64).into();
 v["elapsed"]=(start.elapsed().as_millis() as u64).into();
 }
 let _=tx.send_event(Message::Output(v));
 });
 scan::Scan{epoch,id,sink,seconds:if last>0{((at-last+2).max(1) as u64).min(seconds)}else{seconds}}.run(&req.arg);
 });
 },
 "join"=>send(&view,json!({"membership":rules::membership(serde_json::from_str(a).ok(),serde_json::from_str(&req.data).ok())})),
 "cancel"=>{epoch.advance();},
 "tool"=>{if !actions::launch(a){send(&view,json!({"notice":"Unavailable on this Windows edition or blocked by policy."}))}},
 "repair" if !repairing=>{repairing=true;thread::spawn(move||{let outcome=actions::repair(&req.arg);let _=tx.send_event(Message::Output(json!({"outcome":outcome,"repair":req.arg})));});},
 "save"=>{let msg=actions::save(a,&req.data,window.hwnd()).unwrap_or_else(|e|e);send(&view,json!({"notice":msg}))},
 "drag"=>{let _=window.drag_window();},
 "resize"=>{use ResizeDirection::*;let dir=match a{"n"=>North,"s"=>South,"w"=>West,"e"=>East,"nw"=>NorthWest,"ne"=>NorthEast,"sw"=>SouthWest,_=>SouthEast};let _=window.drag_resize_window(dir);},
 "min"=>window.set_minimized(true),
 "max"=>window.set_maximized(!window.is_maximized()),
 "close"=>{epoch.advance();*control=ControlFlow::Exit},
 _=>()
 }
 },
 _=>()
 }
 })
}
