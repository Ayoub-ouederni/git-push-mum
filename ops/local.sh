#!/bin/bash
# The whole thing on this computer, with a pretend ear and no phone. For looking at the page.
set -euo pipefail
cd "$(dirname "$0")/.."; D=$(mktemp -d); trap 'kill 0' EXIT
PORT=9502 node cell/server.js &
node -e 'require("http").createServer((q,r)=>{q.resume();q.on("end",()=>setTimeout(()=>r.end(JSON.stringify({results:{channels:[{alternatives:[{transcript:process.env.HEARS||"go to sleep habibi",confidence:.99}]}]}})),600))}).listen(9503)' &
node -e 'require("http").createServer((q,r)=>{let b="";q.on("data",(d)=>b+=d);q.on("end",()=>setTimeout(()=>r.end(JSON.stringify({model:"pretend:free",choices:[{message:{content:JSON.stringify({edits:/small|petit/.test(b.split("She says").pop())?[{file:"style.css",find:"font: 11px/1.5",replace:"font: 20px/1.5"}]:[{file:"index.html",find:"It is hot. I am not responsible.",replace:"It is hot. My mum is responsible."}]})}}]})),1500))}).listen(9504)' &
PORT=9501 OPENROUTER_BASE=http://127.0.0.1:9504 GATE_DATA="$D" GATE_URL=http://127.0.0.1:9501 CELL_URL=http://127.0.0.1:9502 DEEPGRAM_BASE=http://127.0.0.1:9503 TELEGRAM_BASE=http://127.0.0.1:1 DEPLOY_URL=http://127.0.0.1:1 SPRITE_CTL=false ROOMS_PER_HOUR=1000 node gate/server.js &
wait
