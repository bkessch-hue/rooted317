import { randomUUID } from 'node:crypto'
import { mkdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Presentation, ServicePlan, SlideLayer, Song, StarterInstallResult } from '../shared/domain'
import { WorshipSyncDatabase } from './database/database'

const palettes = [
  ['#15172c','#8b6de9','#e7dfff'],['#081d29','#1d8b96','#d8ffff'],['#241013','#bd5d69','#ffe8dc'],['#161d12','#668c4d','#efffdc'],
  ['#21162b','#a251b5','#ffe0fa'],['#101b32','#3f65b7','#e2ecff'],['#2a190e','#d08b42','#fff0ce'],['#121f20','#4ba899','#dcfff7'],
  ['#211019','#b54579','#ffe2ef'],['#111827','#596b91','#f3f6ff']
]

function artwork(index: number, animated: boolean): string {
  const [dark, accent, light] = palettes[index % palettes.length]
  const motion = animated ? `<animateTransform attributeName="transform" type="rotate" from="0 960 540" to="360 960 540" dur="24s" repeatCount="indefinite"/>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080"><defs><radialGradient id="g"><stop stop-color="${accent}" stop-opacity=".72"/><stop offset="1" stop-color="${dark}" stop-opacity="0"/></radialGradient><linearGradient id="b" x2="1" y2="1"><stop stop-color="${dark}"/><stop offset="1" stop-color="#08090d"/></linearGradient></defs><rect width="1920" height="1080" fill="url(#b)"/><g opacity=".78">${motion}<circle cx="430" cy="280" r="470" fill="url(#g)"/><circle cx="1510" cy="820" r="600" fill="url(#g)"/><path d="M-120 820 Q420 410 980 760 T2040 420" fill="none" stroke="${light}" stroke-opacity=".16" stroke-width="44"/></g><g fill="${light}" opacity=".12">${Array.from({length:8},(_,i)=>`<circle cx="${180+i*245}" cy="${180+(i%3)*270}" r="${18+(i%4)*9}"/>`).join('')}</g></svg>`
}

function textLayer(slideId: string, content: string, size = 72): SlideLayer {
  return { id:randomUUID(), slideId, type:'text', name:'Editable text', visible:true, locked:false, x:10, y:16, width:80, height:68, rotation:0, opacity:1, content, mediaAssetId:null, fill:'#000000', color:'#ffffff', fontFamily:'Inter', fontSize:size, fontWeight:700, textAlign:'center', lineHeight:1.12, letterSpacing:0, borderRadius:0, position:1 }
}

function templatePresentation(name: string, body: string, background: string, mediaId: string | null, now: string): Presentation {
  const id=randomUUID(); const slideId=randomUUID()
  const layers:SlideLayer[]=[]
  if(mediaId) layers.push({id:randomUUID(),slideId,type:'image',name:'Starter background',visible:true,locked:false,x:0,y:0,width:100,height:100,rotation:0,opacity:1,content:'',mediaAssetId:mediaId,fill:'#000000',color:'#ffffff',fontFamily:'Inter',fontSize:64,fontWeight:700,textAlign:'center',lineHeight:1,letterSpacing:0,borderRadius:0,position:0})
  layers.push(textLayer(slideId,body,name.includes('Lower Third')?44:72))
  return {id,name:`[Starter] ${name}`,aspectRatio:'16:9',width:1920,height:1080,createdAt:now,updatedAt:now,slides:[{id:slideId,presentationId:id,title:name,body,notes:'Editable starter content by EC7 Studios',background,foreground:'#ffffff',position:0,transition:'fade',transitionDurationMs:500,durationSeconds:0,autoAdvance:false,layers}]}
}

export function installStarterLibrary(database: WorshipSyncDatabase, storageDirectory: string): StarterInstallResult {
  if((database.getSettings().starterLibraryVersion??0)>=1) return {alreadyInstalled:true,media:0,presentations:0,songs:0,services:0}
  mkdirSync(storageDirectory,{recursive:true})
  const now=new Date().toISOString(); const mediaIds:string[]=[]
  for(let index=0;index<30;index+=1){const id=randomUUID();const animated=index>=20;const fileName=`starter-${animated?'motion':'still'}-${String(index+1).padStart(2,'0')}.svg`;const path=join(storageDirectory,`${id}.svg`);writeFileSync(path,artwork(index,animated),'utf8');database.saveMediaAsset({id,name:`[Starter] ${animated?'Motion':'Worship'} Background ${index+1}`,type:'image',fileName,mimeType:'image/svg+xml',sizeBytes:statSync(path).size,status:'available',createdAt:now,updatedAt:now},path);mediaIds.push(id)}
  const definitions:Array<[string,number,string]>=[['Lyric Theme',10,'Your lyric text'],['Scripture Theme',10,'Reference\nScripture text'],['Welcome',10,'Welcome\nWe are glad you are here'],['Countdown',5,'Service begins soon'],['Offering',5,'Giving & Generosity'],['Sermon',5,'Message Title\nSpeaker Name'],['Broadcast Lower Third',5,'Speaker Name\nRole'],['Stage Layout',5,'CURRENT LYRIC\n\nNEXT LYRIC']]
  const presentations:Presentation[]=[];let artworkIndex=0
  for(const [category,count,body] of definitions){for(let index=1;index<=count;index+=1){const palette=palettes[artworkIndex%palettes.length];presentations.push(templatePresentation(`${category} ${index}`,body,palette[0],mediaIds[artworkIndex%mediaIds.length],now));artworkIndex+=1}}
  presentations.forEach((presentation)=>database.savePresentation(presentation))
  const songDefinitions=[['Anchored in Your Love','Steady through the changing tide\nYour faithful love will be our guide'],['Light for the Journey','You are the light before our feet\nMercy and truth are where we meet'],['Grace Leads Us Home','Grace leads us home through every season\nHope is alive and You are the reason']]
  const songs:Song[]=songDefinitions.map(([title,lyrics])=>{const id=randomUUID();const sectionId=randomUUID();return{id,title:`[Starter] ${title}`,author:'EC7 Studios',copyright:'Original starter content - EC7 Studios',ccliNumber:'',key:'G',bpm:76,timeSignature:'4/4',language:'en',favorite:false,createdAt:now,updatedAt:now,sections:[{id:sectionId,songId:id,type:'verse',label:'Verse 1',lyrics,position:0}],arrangement:[sectionId]}})
  songs.forEach((song)=>database.saveSong(song))
  const services:ServicePlan[]=Array.from({length:3},(_,index)=>{const id=randomUUID();const presentation=presentations[index];const song=songs[index];return{id,name:`[Starter] Sample Service ${index+1}`,scheduledAt:null,rehearsalNotes:'Editable sample service. Review all items before use.',createdAt:now,updatedAt:now,items:[{id:randomUUID(),servicePlanId:id,type:'presentation',title:presentation.name,referenceId:presentation.id,durationSeconds:180,notes:'Welcome',position:0},{id:randomUUID(),servicePlanId:id,type:'song',title:song.title,referenceId:song.id,durationSeconds:300,notes:'Original sample song',position:1}]}})
  services.forEach((service)=>database.saveService(service));database.patchSettings({starterLibraryVersion:1})
  return {alreadyInstalled:false,media:30,presentations:presentations.length,songs:songs.length,services:services.length}
}
