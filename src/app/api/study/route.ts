import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';
const uuid = z.string().uuid();
const bookStatus = z.enum(['planned','reading','completed']);
const bookSchema = z.object({ title:z.string().trim().min(1).max(200), author:z.string().trim().max(160).default(''), status:bookStatus.default('planned'), started_at:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null), completed_at:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null) });
const lessonSchema = z.object({ title:z.string().trim().min(1).max(200), category:z.string().trim().min(1).max(100).default('Genel ders'), description:z.string().trim().max(3000).default('') });

function errorText(error:{code?:string}|null|undefined, fallback:string) { if (error?.code === 'PGRST205' || error?.code === '42P01') return 'Kitap ve ders alanı henüz kurulmamış. GitHub migration otomasyonunun tamamlanmasını bekleyin.'; if (error?.code === '42501') return 'Bu kişisel kayda erişim yetkiniz yok.'; return fallback; }

export async function GET() {
  const client = await createSupabaseServerClient(); if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.',503);
  const user = await verifiedUser(client); if (!user) return apiError('Oturum açmanız gerekiyor.',401);
  const [books, notes, lessons, tasks] = await Promise.all([
    client.from('personal_books').select('id,user_id,title,author,status,started_at,completed_at,created_at,updated_at').eq('user_id',user.id).order('created_at',{ascending:false}),
    client.from('personal_book_notes').select('id,user_id,book_id,note,created_at,updated_at').eq('user_id',user.id).order('created_at',{ascending:false}),
    client.from('personal_lessons').select('id,user_id,title,category,description,created_at,updated_at').eq('user_id',user.id).order('created_at',{ascending:false}),
    client.from('personal_lesson_tasks').select('id,user_id,lesson_id,title,completed,position,created_at,updated_at').eq('user_id',user.id).order('position',{ascending:true}).order('created_at',{ascending:true}),
  ]);
  const failed = [books,notes,lessons,tasks].find((result) => result.error); if (failed?.error) return apiError(errorText(failed.error,'Kitap ve ders kayıtları yüklenemedi.'),503);
  return json({books:books.data ?? [], notes:notes.data ?? [], lessons:lessons.data ?? [], tasks:tasks.data ?? []});
}

export async function POST(request:NextRequest) {
  const limited = rateLimit(request,'study',60,60_000); if (limited) return limited;
  const body = await readJsonMutation(request,20_000); if (!body.ok) return body.response;
  const client = await createSupabaseServerClient(); if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.',503);
  const user = await verifiedUser(client); if (!user) return apiError('Oturum açmanız gerekiyor.',401);
  const input = body.body as Record<string,unknown>; const action = typeof input.action === 'string' ? input.action : '';
  if (action === 'book') { const parsed=bookSchema.safeParse(input); if (!parsed.success) return apiError('Kitap bilgileri geçersiz.',400); const result=await client.from('personal_books').insert({user_id:user.id,...parsed.data}).select().single(); if(result.error)return apiError(errorText(result.error,'Kitap kaydedilemedi.'),400); return json({book:result.data},201); }
  if (action === 'lesson') { const parsed=lessonSchema.safeParse(input); if (!parsed.success) return apiError('Ders bilgileri geçersiz.',400); const result=await client.from('personal_lessons').insert({user_id:user.id,...parsed.data}).select().single(); if(result.error)return apiError(errorText(result.error,'Ders kaydedilemedi.'),400); return json({lesson:result.data},201); }
  if (action === 'book_note') { const parsed=z.object({book_id:uuid,note:z.string().trim().min(1).max(10000)}).safeParse(input); if(!parsed.success)return apiError('Kitap düşüncesi boş olamaz.',400); const result=await client.from('personal_book_notes').insert({user_id:user.id,...parsed.data}).select().single(); if(result.error)return apiError(errorText(result.error,'Kitap düşüncesi kaydedilemedi.'),400); return json({note:result.data},201); }
  if (action === 'lesson_task') { const parsed=z.object({lesson_id:uuid,title:z.string().trim().min(1).max(300)}).safeParse(input); if(!parsed.success)return apiError('Ders görevi geçersiz.',400); const result=await client.from('personal_lesson_tasks').insert({user_id:user.id,...parsed.data}).select().single(); if(result.error)return apiError(errorText(result.error,'Ders görevi eklenemedi.'),400); return json({task:result.data},201); }
  return apiError('Çalışma alanı işlemi geçersiz.',400);
}

export async function PATCH(request:NextRequest) {
  const body=await readJsonMutation(request,20_000); if(!body.ok)return body.response; const client=await createSupabaseServerClient(); if(!client)return apiError('Supabase bağlantısı yapılandırılmamış.',503); const user=await verifiedUser(client); if(!user)return apiError('Oturum açmanız gerekiyor.',401);
  const input=body.body as Record<string,unknown>; const action=typeof input.action==='string'?input.action:''; const id=typeof input.id==='string'?input.id:'';
  if(action==='book'){const parsed=bookSchema.partial().safeParse(input);if(!parsed.success||!id)return apiError('Kitap bilgileri geçersiz.',400);const result=await client.from('personal_books').update({...parsed.data,updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',user.id).select().single();if(result.error)return apiError(errorText(result.error,'Kitap güncellenemedi.'),400);return json({book:result.data});}
  if(action==='lesson'){const parsed=lessonSchema.partial().safeParse(input);if(!parsed.success||!id)return apiError('Ders bilgileri geçersiz.',400);const result=await client.from('personal_lessons').update({...parsed.data,updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',user.id).select().single();if(result.error)return apiError(errorText(result.error,'Ders güncellenemedi.'),400);return json({lesson:result.data});}
  if(action==='task'){const parsed=z.object({completed:z.boolean().optional(),title:z.string().trim().min(1).max(300).optional()}).safeParse(input);if(!parsed.success||!id)return apiError('Ders görevi geçersiz.',400);const result=await client.from('personal_lesson_tasks').update({...parsed.data,updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',user.id).select().single();if(result.error)return apiError(errorText(result.error,'Ders görevi güncellenemedi.'),400);return json({task:result.data});}
  if(action==='note'){const parsed=z.object({note:z.string().trim().min(1).max(10000)}).safeParse(input);if(!parsed.success||!id)return apiError('Kitap düşüncesi geçersiz.',400);const result=await client.from('personal_book_notes').update({...parsed.data,updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',user.id).select().single();if(result.error)return apiError(errorText(result.error,'Kitap düşüncesi güncellenemedi.'),400);return json({note:result.data});}
  return apiError('Çalışma alanı işlemi geçersiz.',400);
}

export async function DELETE(request:NextRequest) { const body=await readJsonMutation(request,10_000);if(!body.ok)return body.response;const client=await createSupabaseServerClient();if(!client)return apiError('Supabase bağlantısı yapılandırılmamış.',503);const user=await verifiedUser(client);if(!user)return apiError('Oturum açmanız gerekiyor.',401);const input=body.body as Record<string,unknown>;const table=input.kind==='book'?'personal_books':input.kind==='lesson'?'personal_lessons':input.kind==='task'?'personal_lesson_tasks':'personal_book_notes';const id=typeof input.id==='string'?input.id:'';if(!id)return apiError('Kayıt bulunamadı.',400);const result=await client.from(table).delete().eq('id',id).eq('user_id',user.id).select('id').maybeSingle();if(result.error)return apiError(errorText(result.error,'Kayıt silinemedi.'),400);return json({ok:true}); }
