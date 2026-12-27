export type Mode='design'|'prototype'|'preview'|'source';
export interface Frame {id:string;name:string;x:number;y:number;width:number;height:number;html:string;locked?:boolean;hidden?:boolean;sectionId?:string;variantGroup?:string;adopted?:boolean;linkedTo?:string;autoHeight?:boolean;states?:Record<string,string>;state?:string;libraries?:string[]}
export interface Item {id:string;kind:'section'|'note'|'text'|'image'|'arrow'|'comment'|'palette';x:number;y:number;width:number;height:number;text:string;color?:string;locked?:boolean;collapsed?:boolean;targetId?:string}
export interface Board {id:string;name:string;frames:Frame[];items:Item[];libraries?:string[];background?:string}
export interface Link {id:string;from:string;elementId?:string;to:string;trigger:string;action:string;transition:string;duration:number;value?:string;delay?:number;targetElement?:string}
export interface Flow {id:string;name:string;start:string;data?:Record<string,unknown>;device?:string;description?:string}
export interface Asset {id:string;name:string;kind:'image'|'font'|'video'|'svg';data:string;tags?:string[];favorite?:boolean}
export interface ComponentDef {id:string;name:string;html:string;library:string;description?:string;props?:Record<string,string>;variants?:Record<string,string>;version?:number}
export interface Project {version:1;id:string;name:string;revision:number;updatedAt:number;boards:Board[];links:Link[];flows:Flow[];tokens:Record<string,string>;components:ComponentDef[];assets:Asset[];libraries:string[];design:string;data:Record<string,unknown>;platform?:string;style?:string;archived?:boolean}
export interface Selection {boardId:string;frameId?:string;elementId?:string;itemId?:string;frameIds?:string[];elementIds?:string[]}
export interface Activity {agent:string;frameId:string;elementId?:string;action:string;time:number;projectId?:string}
export interface StudioProps {project:Project;board:Board;frame?:Frame;selection:Selection;mode:Mode;select:(value:Selection)=>void;commit:(label:string,change:(draft:Project)=>void)=>void;notify:(text:string)=>void;setMode:(mode:Mode)=>void;reference:(role?:string)=>void;insert:(html:string)=>void}
export const uid=(prefix='id')=>`${prefix}-${crypto.randomUUID().slice(0,12)}`;
export const framesOf=(p:Project)=>p.boards.flatMap(b=>b.frames);
export const getFrame=(p:Project,id?:string)=>framesOf(p).find(f=>f.id===id);
export const makeBoard=(name='画板 1'):Board=>({id:uid('board'),name,frames:[],items:[]});
export const makeFrame=(name='新画布',html='<main data-ds-id="root" style="position:relative;min-height:100vh"></main>',width=390,height=844,x=0,y=0):Frame=>({id:uid('frame'),name,html,width,height,x,y});
export const makeProject=(name:string):Project=>({id:uid('project'),version:1,name,revision:0,updatedAt:Date.now(),boards:[makeBoard()],links:[],flows:[],tokens:{},components:[],assets:[],libraries:[],design:'',data:{}});
