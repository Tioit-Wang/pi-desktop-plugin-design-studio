import type {Project} from '../model'
import {record} from '../core/validate'
import type {Bundle} from '../components/libraries'

type Data = Project['data']
type AuthorKey = 'dsPublished' | 'dsLibraries' | 'dsVariables'

export function isPublishedBundle(bundle:unknown):bundle is Bundle {
  return record(bundle)&&typeof bundle.root==='string'&&Array.isArray(bundle.assets)&&
    record(bundle.tokens)&&Array.isArray(bundle.components)&&bundle.components.some(c=>
      record(c)&&c.id===bundle.root&&typeof c.name==='string'&&typeof c.html==='string')
}

// The v1 project stores both domains in the same free-form JSON object.
// Match the shapes written by the author tools, not a reserved key prefix.
function isAuthorEntry(key:string,value:unknown) {
  switch(key) {
    case 'dsLibraries':
      return Array.isArray(value)&&value.length>0&&value.every(name=>typeof name==='string')
    case 'dsPublished':
      return Array.isArray(value)&&value.some(isPublishedBundle)
    case 'dsVariables':
      return record(value)&&typeof value.active==='string'&&Array.isArray(value.themes)&&
        value.themes.some(t=>record(t)&&typeof t.name==='string'&&Array.isArray(t.variables))
    default:return false
  }
}

// Escape only exact collisions. Ordinary mock data stays flat for existing readers.
const escapeKey='$designStudio.simulation'
function split({data}:Project) {
  const author:Data={}, simulation:Data={...data}
  for(const key of Object.keys(data))if(isAuthorEntry(key,data[key])) {
    author[key]=data[key]
    delete simulation[key]
  }
  const escaped=data[escapeKey]
  if(record(escaped)&&escaped.version===1&&Object.keys(escaped).length===2&&record(escaped.values)&&Object.keys(escaped.values).length&&
    Object.keys(escaped.values).every(key=>key===escapeKey||key==='dsLibraries'||key==='dsPublished'||key==='dsVariables')) {
    delete simulation[escapeKey]
    return {author,simulation:{...simulation,...escaped.values}}
  }
  return {author,simulation}
}
function combine(author:Data,simulation:Data) {
  const data={...simulation,...author}, escaped:Data={}
  for(const [key,value] of Object.entries(simulation)) {
    if(key===escapeKey||Object.hasOwn(author,key)||isAuthorEntry(key,value)) {
      escaped[key]=value
      if(!Object.hasOwn(author,key))delete data[key]
    }
  }
  if(Object.keys(escaped).length)data[escapeKey]={version:1,values:escaped}
  return data
}
export function authorData(project:Project,key:AuthorKey) {
  const value=project.data[key]
  return isAuthorEntry(key,value)?value:undefined
}
export function simulationData(project:Project) {
  return split(project).simulation
}
export function replaceSimulationData(project:Project,data:Data) {
  project.data=combine(split(project).author,data)
}
export function setAuthorData(project:Project,key:AuthorKey,value:unknown) {
  const {author,simulation}=split(project)
  project.data=combine({...author,[key]:value},simulation)
}
