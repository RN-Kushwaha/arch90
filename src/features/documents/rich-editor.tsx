"use client";
import {useEditor,EditorContent} from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Image from '@tiptap/extension-image';
import {TableKit} from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import {TextStyle,Color} from '@tiptap/extension-text-style';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import {EditorToolbar} from '@/features/documents/editor-toolbar';
export function RichEditor({content,onChange,readOnly=false}:{content:string;onChange:(value:string)=>void;readOnly?:boolean}){
 const editor=useEditor({extensions:[StarterKit,Placeholder.configure({placeholder:'Write your design, trade-offs and decisions…'}),Image,TableKit,TextAlign.configure({types:['heading','paragraph']}),TextStyle,Color,Subscript,Superscript],content,editable:!readOnly,immediatelyRender:false,onUpdate:({editor})=>onChange(editor.getHTML())});
 if(!editor)return <p>Loading editor…</p>;
 return <div className="rich-editor">{!readOnly&&<EditorToolbar editor={editor}/>}<EditorContent editor={editor}/></div>;
}
