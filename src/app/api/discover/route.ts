import { requireApiAccess } from "@/lib/auth/access";
import {NextRequest,NextResponse} from 'next/server';
export const runtime='nodejs';
export async function GET(request:NextRequest){
  const denied = await requireApiAccess();
  if (denied) return denied;
 const query=request.nextUrl.searchParams.get('q')?.trim();if(!query||query.length>200)return NextResponse.json({error:'Enter a search of up to 200 characters.'},{status:400});
 const key=process.env.YOUTUBE_API_KEY||process.env.NEXT_YOUTUBE_KEY;if(!key)return NextResponse.json({code:'youtube-not-configured',error:'Set YOUTUBE_API_KEY in .env.local and restart the server to search YouTube.'},{status:503});
 try{const url=new URL('https://www.googleapis.com/youtube/v3/search');for(const [k,v] of Object.entries({part:'snippet',type:'video',videoEmbeddable:'true',maxResults:'12',q:query,key}))url.searchParams.set(k,v);
 const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(12000)});if(!response.ok)return NextResponse.json({error:`YouTube search returned HTTP ${response.status}. Check your key and quota.`},{status:502});
 const data=await response.json();return NextResponse.json({results:(data.items||[]).filter((x:{id?:{videoId?:string}})=>x.id?.videoId).map((x:{id:{videoId:string};snippet:{title:string;channelTitle:string;description:string}})=>({id:x.id.videoId,title:x.snippet.title,channel:x.snippet.channelTitle,description:x.snippet.description}))},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:'Unable to reach YouTube.'},{status:502})}
}
