import {makeFrame, makeProject, uid, type Project} from '../../model'

export type Destination = 'local' | 'folder' | 'workspace'
export type Page = 'recent' | 'projects' | 'favorites' | 'archive' | 'templates'
export type Sort = 'updated' | 'name' | 'recent'
export type Preferences = {favorites:string[], recent:string[], list:boolean}

export function preferences(raw:string | null):Preferences {
  const ids = (values:unknown) => Array.isArray(values) ? values.filter((v):v is string => typeof v === 'string') : []
  let data
  try { data = JSON.parse(raw || '{}') } catch { data = {} }
  return {favorites:ids(data?.favorites), recent:ids(data?.recent), list:data?.list === true}
}

export function nameError(name:string) {
  const value = name.trim()
  if (!value) return '请输入项目名称'
  if (value.length > 100) return '项目名称不能超过 100 个字符'
  if (/[\\/:*?"<>|\u0000-\u001f]|\.$/.test(value) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(value)) return '请使用有效的文件夹名称，不含路径或特殊符号'
  return ''
}

export function blankProject(name:string, width=390, height=844):Project {
  const project = makeProject(name.trim())
  project.boards[0].frames.push(makeFrame('画布 1', undefined, width, height))
  return project
}

export function copyProject(source:Project, projects:Project[]):Project {
  const copy = structuredClone(source)
  copy.id = uid('project')
  copy.updatedAt = Date.now()
  copy.revision = 0
  delete copy.archived
  const base = Array.from(source.name).slice(0,45).join('') + ' 副本'
  const taken = new Set(projects.map(p => p.name))
  copy.name = base
  for (let i=2; taken.has(copy.name); i++) copy.name = `${base} ${i}`
  return copy
}

export function selectProjects(projects:Project[], page:Page, query:string, sort:Sort, prefs:Preferences) {
  const order = new Map(prefs.recent.map((id,i) => [id,i]))
  const filtered = projects.filter(p => !!p.archived === (page === 'archive') &&
    (page !== 'favorites' || prefs.favorites.includes(p.id)) &&
    p.name.toLowerCase().includes(query.trim().toLowerCase()))
  return filtered.sort((a,b) => {
    if (sort === 'name') return a.name.localeCompare(b.name,'zh-CN',{numeric:true})
    if (sort === 'recent') {
      const delta = (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity)
      if (delta) return delta
    }
    return b.updatedAt - a.updatedAt
  })
}
