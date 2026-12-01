import { NextResponse } from 'next/server';
import { fetchPitPhotoByIdFromDb } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id')?.trim();

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Se requiere el parámetro id' },
        { status: 400 }
      );
    }

    const photo = await fetchPitPhotoByIdFromDb(id);
    if (!photo) {
      return NextResponse.json(
        { success: false, error: 'Foto no encontrada' },
        { status: 404 }
      );
    }

    if (photo.blobUrl) {
      return NextResponse.redirect(photo.blobUrl, {
        status: 307,
        headers: {
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    }

    if (!photo.buffer) {
      return NextResponse.json(
        { success: false, error: 'Contenido de la foto no disponible' },
        { status: 404 }
      );
    }

    const safeFileName = (photo.fileName || 'photo').replace(/["\\\r\n]/g, '_');
    return new NextResponse(new Uint8Array(photo.buffer), {
      status: 200,
      headers: {
        'Content-Type': photo.mimeType,
        'Content-Disposition': `inline; filename="${safeFileName}"`,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (error: any) {
    console.error('Error sirviendo foto de Pit en Analytics:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Error al obtener la foto' },
      { status: 500 }
    );
  }
}
