import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { jsPDF } from 'jspdf';
import { env, isSupabaseConfigured } from './env';
import { getSupabaseClient } from './supabaseClient';

export interface CertificateData {
  studentName: string;
  className: string;
  hijriYear: string;
  dateLabel: string;
  waliId: string | null;
  achievements: string[];
}

// Nama wali diambil jika diizinkan database; jika tidak, dibiarkan titik-titik
async function getWaliName(waliId: string | null): Promise<string> {
  const blank = '(..............................................)';
  if (!waliId || env.dataMode !== 'supabase' || !isSupabaseConfigured()) return blank;
  const { data } = await getSupabaseClient().from('profiles').select('full_name').eq('id', waliId).maybeSingle();
  return (data?.full_name as string | undefined) ?? blank;
}

export async function downloadCertificate(cert: CertificateData): Promise<void> {
  const waliName = await getWaliName(cert.waliId);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const mid = 148.5;

  const text = (value: string, y: number, size: number, bold = false, x = mid) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    // Perkecil jika teks terlalu panjang
    const width = doc.getTextWidth(value);
    if (width > 250) doc.setFontSize((size * 250) / width);
    doc.text(value, x, y, { align: 'center' });
  };

  doc.setDrawColor('#17B5C9');
  doc.setLineWidth(3);
  doc.rect(8, 8, 281, 194);
  doc.setDrawColor('#FFC93C');
  doc.setLineWidth(1);
  doc.rect(13, 13, 271, 184);

  doc.setTextColor('#0A3D4D');
  text(env.schoolName, 30, 15, true);
  text('SERTIFIKAT CAPAIAN IBADAH', 48, 28, true);
  text(`Ramadhan ${cert.hijriYear}`, 58, 14);
  text('Diberikan kepada', 74, 12);
  text(cert.studentName, 89, 26, true);
  text(`Kelas ${cert.className}`, 98, 13);
  text('atas keberhasilannya meraih seluruh capaian ibadah:', 112, 12);
  cert.achievements.forEach((item, i) => {
    text(item, 122 + Math.floor(i / 2) * 7, 11, false, i % 2 === 0 ? 90 : 207);
  });
  text(cert.dateLabel, 155, 11, false, 225);
  text('Wali Kelas', 162, 11, false, 225);
  text(waliName, 186, 11, true, 225);

  const fileName = `Sertifikat-${cert.studentName.replace(/[^\p{L}\p{N}]+/gu, '-')}.pdf`;

  if (!Capacitor.isNativePlatform()) {
    doc.save(fileName);
    return;
  }

  // Di Android: simpan sementara lalu buka menu Bagikan/Simpan
  const { uri } = await Filesystem.writeFile({
    path: fileName,
    data: doc.output('datauristring').split(',')[1],
    directory: Directory.Cache,
  });
  await Share.share({ title: fileName, files: [uri] });
}
