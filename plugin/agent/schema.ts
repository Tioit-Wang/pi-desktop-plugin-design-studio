type Schema = {
  type?: 'object' | 'string' | 'number' | 'integer' | 'array' | 'null';
  enum?: string[]; properties?: Record<string, Schema>; required?: string[];
  additionalProperties?: false | Schema; items?: Schema; oneOf?: Schema[];
  minimum?: number; maximum?: number; maxLength?: number; minLength?: number;
  minItems?: number; maxItems?: number; pattern?: string; maxProperties?: number;
};
export type Args = Record<string, unknown>;
export class UserError extends Error {}
export function requireThat(ok: unknown, message = '参数不符合工具声明'): asserts ok {
  if (!ok) throw new UserError(message);
}
const obj = (properties: Record<string, Schema>, required = Object.keys(properties)): Schema =>
  ({ type: 'object', properties, required, additionalProperties: false });
const str = (maxLength: number, minLength = 1): Schema => ({type:'string',maxLength,minLength});
const choice = (...values: string[]): Schema => ({type:'string',enum:values});
const num = (minimum: number, maximum: number): Schema => ({type:'number',minimum,maximum});
const int = (min: number, max: number): Schema => ({ ...num(min,max), type:'integer' });
const array = (items: Schema, maxItems = 20): Schema => ({type:'array',items,minItems:1,maxItems});
const id: Schema = {...str(128),pattern:'^[A-Za-z0-9_-]+$'};
const ref = str(512), name = str(100), html = str(64000), text = str(4096,0);
const coordinate = num(-100000,100000), size = num(1,16384);
const geometry = {x:coordinate,y:coordinate,width:size,height:size};
const target = {frameId:id,elementId:id};
const patch: Schema = {type:'object',maxProperties:32,additionalProperties:{oneOf:[str(500,0),{type:'null'}]}};
const revision = int(0,Number.MAX_SAFE_INTEGER);
const writes = {ref,revision,requestId:id};
const write = (fields:Record<string,Schema>, required:string[]) => obj({...writes,...fields},[...Object.keys(writes),...required]);
const operation: Schema = {oneOf:[
  obj({action:choice('patch'),...target,text,style:patch,attrs:patch},['action','frameId','elementId']),
  obj({action:choice('insert'),frameId:id,parentId:id,html},['action','frameId','html']),
  obj({action:choice('move'),...target,parentId:id,beforeId:id},['action','frameId','elementId','parentId']),
  obj({action:choice('layout'),frameId:id,name,...geometry},['action','frameId']),
  obj({action:choice('note'),itemId:id,text}),
]};
const page = {offset:int(0,1000000),limit:int(1,60)};
const schemas:Record<string,Schema> = {
  design_query: obj({ref,action:choice('scope','frames','elements','source','design','tokens','components','assets','prototype','history','check','handoff','item'),...target,...page,search:str(80)},['ref','action']),
  design_render: obj({ref,...target,scale:num(0.25,2),crop:obj({x:num(0,16384),y:num(0,16384),width:size,height:size})},['ref']),
  design_edit: write({operations:array(operation)},['operations']),
  design_frames: write({frames:array(obj({name,html,...geometry},['name']),10)},['frames']),
  design_redesign: write({frameId:id,name,html},['frameId','name']),
  design_prototype: write({action:choice('link','flow'),...target,to:id,name,transition:choice('fade','none','slide'),duration:int(0,3000)},['action','frameId']),
  design_component: write({action:choice('extract','insert'),...target,name,componentId:id},['action','frameId']),
  design_system: write({action:choice('append','token'),key:id,value:str(160),text:str(4096)},['action']),
  design_undo: write({groupId:id},['groupId']),
};
const descriptions:Record<string,string> = {
  design_query:'读取本轮用户的 ds: 引用。先 scope 获取范围和 revision，design 读 DESIGN.md；elements/source/check/handoff 按画布或元素读取。offset 从 0 开始，source/design 每页最多 6000 字。history 查看可撤销组。',
  design_render:'仅取引用内的画布、元素或参考图。按需裁剪，返回带来源的受限图像；不可用时改用结构查询。',
  design_edit:'一次事务按序局部 patch（text、style、attrs）、insert 静态片段、move 元素、layout 调画布、note 改便签。写操作传查询的 revision 和本轮唯一 requestId，原样重试不重复写。',
  design_frames:'在获准修改的画板批建 1–10 张画布，默认横向排列。html 仅静态页面，禁止脚本和外链。',
  design_redesign:'整体改版或复制为并排独立新画布，原稿不动。html 可选；省略则复制。',
  design_prototype:'添加原型连接 link（to 为同一引用内的目标画布）或流程入口 flow（需 name）。',
  design_component:'在已授权画板提取元素为项目组件（extract 需 name、elementId），或插入现有组件实例（insert 需 componentId）。仅用户明确要求时提取。',
  design_system:'仅“修改规范”授权可追加项目 DESIGN.md 段落（text）或新增独立变量（key、value）。不覆盖现有变量。',
  design_undo:'仅用户明确要求撤销时，按 history 的 groupId 整轮反向合并本会话已结束的设计改动。仅限当前修改授权覆盖的目标。',
};
export const toolDefinitions: {name:string;description:string;risk:'low'|'medium'|'high';schema:object}[] =
  Object.entries(schemas).map(([name,schema])=>({name,schema,description:descriptions[name],
    risk:name==='design_query'||name==='design_render'?'low':name==='design_undo'?'high':'medium'}));

// The host's schema is a discovery aid, not a security boundary. Enforce the same
// closed object shapes again for direct invocations, including nested operations.
function valid(s: Schema, v: unknown): boolean {
  if (s.oneOf) return s.oneOf.filter(alt=>valid(alt,v)).length===1;
  switch(s.type) {
    case 'null': return v===null;
    case 'string': return typeof v==='string' && v.length>=(s.minLength??0) && v.length<=(s.maxLength??Infinity)
      && (!s.enum||s.enum.includes(v)) && (!s.pattern||new RegExp(s.pattern).test(v));
    case 'integer': case 'number': return typeof v==='number' && Number.isFinite(v) && (s.type!=='integer'||Number.isSafeInteger(v))
      && v>=s.minimum! && v<=s.maximum!;
    case 'array': return Array.isArray(v) && v.length>=s.minItems! && v.length<=s.maxItems! && Array.from(v).every(x=>valid(s.items!,x));
    case 'object': {
      if (!v || typeof v!=='object' || Array.isArray(v) || ![null,Object.prototype].includes(Object.getPrototypeOf(v))) return false;
      const keys=Object.keys(v);
      if (keys.length>(s.maxProperties??64) || s.required?.some(k=>!Object.hasOwn(v,k))) return false;
      return keys.every(k=>{
        if (k.length>100 || Object.hasOwn(Object.prototype,k) || k==='prototype') return false;
        const field=s.properties && Object.hasOwn(s.properties,k)?s.properties[k]:s.additionalProperties;
        return !!field && valid(field,(v as Args)[k]);
      });
    }
    default: return false;
  }
}
export function checkArgs(name:string, params:Args) {
  requireThat(Object.hasOwn(schemas,name) && valid(schemas[name],params) && JSON.stringify(params).length<=160000);
}
