const test=require('node:test'),assert=require('node:assert/strict')
const {sanitized,asCSV,reportText,asHTML}=require('../ui/reports.js')
global.esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const m={mode:'Technician',actions:[],findings:[],scans:[],notes:'<script>bad()</script>',inventory:[{key:'Device',state:'Collected',rows:[{Name:'=formula',Drive:'C:'}]}]}
test('safe CSV cells',()=>assert.ok(asCSV(m).includes("'=formula")))
test('escape HTML',()=>assert.ok(!asHTML(m).includes('<script>')))
test('technician report includes inventory',()=>assert.match(reportText(m),/Drive C:/))
test('redact identifiers and unknown fields by default',()=>{
for(const k of ['Process','Name','IPv4','Serial','Organization','MAC','Profile','DNS','Future','Build'])assert.equal(sanitized(k,'sensitive'),'[redacted]')
assert.equal(sanitized('Windows','Microsoft Windows 11 Pro'),'Windows 11')
})

