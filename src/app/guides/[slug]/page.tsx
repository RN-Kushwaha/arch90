import { StudyApp } from "@/features/study-workspace/study-app";
export default async function Page({params}:{params:Promise<{slug:string}>}){const {slug}=await params;return <StudyApp page="guides" slug={slug} />;}
