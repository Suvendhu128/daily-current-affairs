import express from "express";
import Parser from "rss-parser";
import OpenAI from "openai";
import cron from "node-cron";
import dotenv from "dotenv";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const parser = new Parser({timeout:15000, headers:{"User-Agent":"DailyCurrentAffairs/1.0"}});
const PORT = process.env.PORT || 3000;
const CACHE = path.join(__dirname, "data.json");
const openai = process.env.OPENAI_API_KEY ? new OpenAI({apiKey:process.env.OPENAI_API_KEY}) : null;
app.use(express.static(path.join(__dirname,"public")));
app.use(express.json());

const FEEDS = [
  {category:"India",url:"https://indianexpress.com/section/india/feed/"},
  {category:"India",url:"https://www.thehindu.com/news/national/feeder/default.rss"},
  {category:"World",url:"https://feeds.bbci.co.uk/news/world/rss.xml"},
  {category:"Technology",url:"https://techcrunch.com/feed/"},
  {category:"Business",url:"https://feeds.bbci.co.uk/news/business/rss.xml"}
];
let cache={updatedAt:null,articles:[],questions:[]};
async function loadCache(){try{cache=JSON.parse(await fs.readFile(CACHE,"utf8"))}catch{}}
async function saveCache(){await fs.writeFile(CACHE,JSON.stringify(cache,null,2))}
function stripHtml(s=""){return s.replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim().slice(0,5000)}
async function makeBriefing(items){
  if(!openai) return items.map(x=>({...x,summary:stripHtml(x.contentSnippet||x.content||x.title).slice(0,450),hi:"हिंदी सारांश बनाने के लिए OPENAI_API_KEY कॉन्फ़िगर करें।"}));
  const prompt=`You are a neutral current-affairs editor. For each news item, create a concise factual summary in English (2-3 sentences) and Hindi (2-3 sentences). Do not add facts not present in the source. Preserve uncertainty and attribute claims. Return JSON only: {"articles":[{"id":...,"summary":...,"hi":...}]}. Items: ${JSON.stringify(items.map(x=>({id:x.id,title:x.title,description:x.description})))}`
  const response=await openai.chat.completions.create({model:process.env.OPENAI_MODEL||"gpt-4.1-mini",response_format:{type:"json_object"},messages:[{role:"system",content:"Return valid JSON only."},{role:"user",content:prompt}],temperature:0.2});
  const parsed=JSON.parse(response.choices[0].message.content);
  const map=new Map((parsed.articles||[]).map(x=>[x.id,x]));
  return items.map(x=>({...x,...(map.get(x.id)||{})}));
}
async function makeQuiz(items){
 if(!openai) return [];
 const prompt=`Create 5 objective, factual multiple-choice current-affairs questions based only on these article titles and summaries. Four options each, exactly one correct. Include a concise explanation. Avoid claims not supported by the articles. Return JSON only as {"questions":[{"question":"...","options":["...","...","...","..."],"answer":0,"explanation":"..."}]}. Articles: ${JSON.stringify(items.map(x=>({title:x.title,summary:x.summary,hi:x.hi,source:x.source})))}`
 const response=await openai.chat.completions.create({model:process.env.OPENAI_MODEL||"gpt-4.1-mini",response_format:{type:"json_object"},messages:[{role:"system",content:"Return valid JSON only. Do not invent current facts."},{role:"user",content:prompt}],temperature:0.2});
 return JSON.parse(response.choices[0].message.content).questions||[];
}
async function refresh(){
 const gathered=[];
 for(const feed of FEEDS){
  try{
   const data=await parser.parseURL(feed.url);
   for(const item of (data.items||[]).slice(0,8)){
    if(!item.title||!item.link)continue;
    gathered.push({id:item.guid||item.link,category:feed.category,title:stripHtml(item.title),description:stripHtml(item.contentSnippet||item.content||item.summary||""),url:item.link,source:data.title||new URL(feed.url).hostname,date:item.isoDate?new Date(item.isoDate).toLocaleDateString("en-IN"):"Recently"});
   }
  }catch(err){console.error("Feed failed:",feed.url,err.message)}
 }
 const unique=[...new Map(gathered.map(x=>[x.url,x])).values()].slice(0,30);
 if(!unique.length)throw new Error("No RSS articles could be retrieved");
 const summarized=await makeBriefing(unique);
 const questions=await makeQuiz(summarized);
 cache={updatedAt:new Date().toISOString(),articles:summarized,questions};
 await saveCache();
 console.log(`Briefing refreshed: ${summarized.length} articles`);
 return cache;
}
app.get("/api/briefing",(req,res)=>res.json(cache));
app.get("/api/quiz",(req,res)=>res.json({questions:cache.questions||[]}));
app.post("/api/refresh",async(req,res)=>{try{res.json(await refresh())}catch(e){res.status(500).json({error:e.message})}});
app.get("/api/status",(req,res)=>res.json({updatedAt:cache.updatedAt,articleCount:cache.articles.length,aiEnabled:!!openai}));
cron.schedule("0 6 * * *",()=>refresh().catch(e=>console.error("Daily refresh failed:",e.message)),{timezone:"Asia/Kolkata"});
await loadCache();
if(!cache.articles?.length){refresh().catch(e=>console.error("Initial refresh failed:",e.message))}
app.listen(PORT,()=>console.log(`Daily Current Affairs running at http://localhost:${PORT}`));
