import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dialog, type BrowserWindow } from 'electron'
import { z } from 'zod'
import type { BibleTranslation } from '../shared/domain'
import { WorshipSyncDatabase } from './database/database'

const translationFileSchema=z.object({translation:z.object({abbreviation:z.string().trim().min(1).max(30),name:z.string().trim().min(1).max(160),language:z.string().trim().min(1).max(80),edition:z.string().max(120).default(''),licenseType:z.string().trim().min(1).max(80),licenseText:z.string().trim().min(1).max(10000),source:z.string().max(1000).default(''),attribution:z.string().max(2000).default('')}),books:z.array(z.object({name:z.string().trim().min(1).max(120),abbreviation:z.string().trim().min(1).max(30),chapters:z.array(z.array(z.string().trim().min(1).max(5000)).min(1)).min(1)})).min(1).max(100)})

export class BibleService {
  constructor(private readonly database:WorshipSyncDatabase,private readonly getWindow:()=>BrowserWindow|null){}
  async importTranslation():Promise<BibleTranslation|null>{
    const options:Electron.OpenDialogOptions={title:'Import Authorized Bible Translation',properties:['openFile'],filters:[{name:'WorshipSync Bible JSON',extensions:['json']}]};const window=this.getWindow();const result=window&&!window.isDestroyed()?await dialog.showOpenDialog(window,options):await dialog.showOpenDialog(options);if(result.canceled||!result.filePaths[0])return null
    const parsed=translationFileSchema.parse(JSON.parse(readFileSync(result.filePaths[0],'utf8')));const id=randomUUID();return this.database.installBibleTranslation({id,...parsed.translation,books:parsed.books.map((book,order)=>({id:randomUUID(),order,name:book.name,abbreviation:book.abbreviation,chapters:book.chapters}))})
  }
}
