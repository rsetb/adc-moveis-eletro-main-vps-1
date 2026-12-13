import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

const STAFF_ROLES = ['admin', 'gerente', 'vendedor', 'vendedor_externo', 'vendedor_cobranca'];
/** Abertos no navegador; o resto é sempre baixado. */
const INLINE_TYPES = /^(image\/(png|jpe?g|gif|webp|bmp)|application\/pdf)$/i;

/**
 * Conteúdo de um arquivo das Pastas (documentos de clientes), só para a equipe
 * logada. Antes a tela recebia o conteúdo de todos os arquivos de uma vez.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const session = await getSession();
    if (!session?.userId || !STAFF_ROLES.includes(session.role)) {
        return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    }

    const { id } = await params;
    const file = await db.folderFile.findUnique({
        where: { id },
        select: { name: true, mimeType: true, dataUrl: true },
    });
    if (!file) return NextResponse.json({ error: 'Arquivo não encontrado.' }, { status: 404 });

    const comma = file.dataUrl.indexOf(',');
    if (!file.dataUrl.startsWith('data:') || comma < 0) {
        return NextResponse.json({ error: 'Arquivo corrompido.' }, { status: 500 });
    }
    const header = file.dataUrl.slice(5, comma);
    const isBase64 = header.endsWith(';base64');
    const body = file.dataUrl.slice(comma + 1);
    const buffer = isBase64 ? Buffer.from(body, 'base64') : Buffer.from(decodeURIComponent(body), 'utf8');
    const contentType = (header.split(';')[0] || file.mimeType || 'application/octet-stream').toLowerCase();
    const inline = INLINE_TYPES.test(contentType);
    const filename = encodeURIComponent(file.name || 'arquivo');

    return new Response(new Uint8Array(buffer), {
        headers: {
            // Tipos que poderiam rodar código (HTML, SVG...) vão como download, sem
            // adivinhação de tipo.
            'Content-Type': inline ? contentType : 'application/octet-stream',
            'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${filename}`,
            'Content-Length': String(buffer.length),
            // O Chrome se recusa a abrir PDF isolado ("bloqueado pelo Chrome"); o PDF
            // já roda protegido no leitor do navegador. O resto continua isolado.
            ...(contentType === 'application/pdf'
                ? {}
                : { 'Content-Security-Policy': "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'" }),
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'private, max-age=3600',
        },
    });
}
