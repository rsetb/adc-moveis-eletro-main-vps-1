'use server';

import { db } from '@/lib/db';
import type { PersonFolder, FolderFile } from '@/lib/types';
import { requireSession } from '@/lib/auth-guard';

function mapFolder(f: any, files: any[] = []): PersonFolder {
  return {
    id: f.id,
    name: f.name,
    observations: f.observations ?? undefined,
    createdById: f.createdById ?? undefined,
    createdByName: f.createdByName ?? undefined,
    createdAt: f.createdAt instanceof Date ? f.createdAt.toISOString() : String(f.createdAt),
    updatedAt: f.updatedAt instanceof Date ? f.updatedAt.toISOString() : String(f.updatedAt),
    files: files.map(mapFile),
  };
}

/** Tudo menos o conteúdo (dataUrl), que fica no link do arquivo. */
const FILE_LIST_SELECT = {
  id: true, folderId: true, name: true, fileType: true, mimeType: true,
  size: true, observations: true, createdAt: true,
} as const;

/** Mesmo limite que a tela mostra. */
const MAX_FILE_BYTES = 10 * 1024 * 1024;

function mapFile(f: any): FolderFile {
  return {
    id: f.id,
    folderId: f.folderId,
    name: f.name,
    fileType: f.fileType as 'image' | 'document',
    mimeType: f.mimeType ?? undefined,
    size: f.size ?? undefined,
    // Link protegido por login (api/pastas/arquivos). Antes a lista trazia o
    // conteúdo de TODOS os arquivos de todas as pastas de uma vez.
    dataUrl: `/api/pastas/arquivos/${encodeURIComponent(f.id)}`,
    observations: f.observations ?? undefined,
    createdAt: f.createdAt instanceof Date ? f.createdAt.toISOString() : String(f.createdAt),
  };
}

export async function getFoldersAction(): Promise<PersonFolder[]> {
  try {
    await requireSession();
    const folders = await db.personFolder.findMany({
      orderBy: { name: 'asc' },
      include: { files: { orderBy: { createdAt: 'asc' }, select: FILE_LIST_SELECT } },
    });
    return folders.map(f => mapFolder(f, f.files));
  } catch {
    return [];
  }
}

export async function createFolderAction(
  name: string,
  _userId?: string,
  _userName?: string,
): Promise<{ success: boolean; folder?: PersonFolder; error?: string }> {
  try {
    const session = await requireSession();
    const folder = await db.personFolder.create({
      data: { name: name.trim(), createdById: session.userId, createdByName: session.name },
      include: { files: true },
    });
    return { success: true, folder: mapFolder(folder, folder.files) };
  } catch (error: any) {
    return { success: false, error: error.message || 'Erro ao criar pasta.' };
  }
}

export async function updateFolderAction(
  id: string,
  data: { name?: string; observations?: string },
): Promise<{ success: boolean; folder?: PersonFolder; error?: string }> {
  try {
    await requireSession();
    const folder = await db.personFolder.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name.trim() } : {}),
        ...(data.observations !== undefined ? { observations: data.observations } : {}),
      },
      include: { files: { orderBy: { createdAt: 'asc' }, select: FILE_LIST_SELECT } },
    });
    return { success: true, folder: mapFolder(folder, folder.files) };
  } catch (error: any) {
    return { success: false, error: error.message || 'Erro ao atualizar pasta.' };
  }
}

export async function deleteFolderAction(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    await requireSession();
    await db.personFolder.delete({ where: { id } });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || 'Erro ao excluir pasta.' };
  }
}

export async function addFileToFolderAction(
  folderId: string,
  file: { name: string; fileType: 'image' | 'document'; mimeType: string; size: number; dataUrl: string },
): Promise<{ success: boolean; file?: FolderFile; error?: string }> {
  try {
    await requireSession();
    // Conteúdo conferido no servidor: precisa ser um arquivo em base64 e respeitar
    // o limite (antes valia o tamanho informado pelo navegador).
    const match = /^data:([\w.+-]+\/[\w.+-]+)?(;[\w=.+-]+)*;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(file?.dataUrl || ''));
    if (!match) throw new Error('Arquivo inválido.');
    const bytes = Math.floor((match[3].length * 3) / 4) - (match[3].endsWith('==') ? 2 : match[3].endsWith('=') ? 1 : 0);
    if (bytes <= 0) throw new Error('Arquivo vazio.');
    if (bytes > MAX_FILE_BYTES) throw new Error('Arquivo maior que 10 MB.');
    const mimeType = (match[1] || String(file.mimeType || '') || 'application/octet-stream').slice(0, 100);
    const created = await db.folderFile.create({
      data: {
        folderId,
        name: String(file.name || 'arquivo').slice(0, 200),
        fileType: mimeType.startsWith('image/') ? 'image' : 'document',
        mimeType,
        size: bytes,
        dataUrl: file.dataUrl,
      },
      select: FILE_LIST_SELECT,
    });
    return { success: true, file: mapFile(created) };
  } catch (error: any) {
    return { success: false, error: error.message || 'Erro ao salvar arquivo.' };
  }
}

export async function updateFileObservationsAction(
  fileId: string,
  observations: string,
): Promise<{ success: boolean; file?: FolderFile; error?: string }> {
  try {
    await requireSession();
    const updated = await db.folderFile.update({
      where: { id: fileId },
      data: { observations },
      select: FILE_LIST_SELECT,
    });
    return { success: true, file: mapFile(updated) };
  } catch (error: any) {
    return { success: false, error: error.message || 'Erro ao salvar observação.' };
  }
}

export async function deleteFileAction(fileId: string): Promise<{ success: boolean; error?: string }> {
  try {
    await requireSession();
    await db.folderFile.delete({ where: { id: fileId } });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || 'Erro ao excluir arquivo.' };
  }
}
