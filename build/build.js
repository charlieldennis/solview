/* builds public/index.html from the sources in build/src */
const fs=require('fs'),path=require('path');const src=p=>fs.readFileSync(path.join(__dirname,'src',p),'utf8');
const mark=`<svg xmlns='http://www.w3.org/2000/svg' viewBox='4 10 56 56'><path d='M14 34 A18 18 0 0 1 50 34 Z' fill='#E8B23A'/><rect x='14' y='38' width='36' height='5' rx='2.5' fill='#111110'/><rect x='10' y='46' width='44' height='5' rx='2.5' fill='#111110'/><rect x='6' y='54' width='52' height='5' rx='2.5' fill='#111110'/></svg>`;
const html=`<!DOCTYPE html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<title>Solview demo</title>
<meta name="claude:search" content="Solview, a clickable demo of a monitoring platform for solar farms with batteries. Shows live output, a 3D site with moving trackers, predictive maintenance, energy losses, battery health, grid and market, alarms, approvals and reports. Light interface with an amber accent. All data is simulated.">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(mark)}">
<style>
${src('fonts.css')}
${src('style.css')}
</style>
</head>
<body>
<div id="app" class="app"></div>
<script>
${src('three.min.js')}
</script>
<script>
${['data.js','core.js','pages.js','scn.js','twin.js','parts.js','leads.js'].map(src).join('\n')}
boot();
</script>
</body>
</html>`;
fs.writeFileSync(path.join(__dirname,'..','public','index.html'),html);console.log('written',html.length);
