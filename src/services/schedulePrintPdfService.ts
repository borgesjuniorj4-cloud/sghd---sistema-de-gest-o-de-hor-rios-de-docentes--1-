import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ScheduleItem,
  Teacher,
  Subject,
  ClassGroup,
  Room,
  AcademicPeriod,
  DayOfWeek,
} from '../types';
import { DAYS_OF_WEEK, TIME_SLOTS } from '../data/initialData';
import { loadUniversityLogo } from './pdfLogoService';

export interface SchedulePrintPdfOptions {
  title: string;
  subtitle?: string;
  periodLabel?: string;
  breakNote?: string;
  semesterInfo?: string;
  schedules: ScheduleItem[];
  teachers: Teacher[];
  subjects: Subject[];
  classes: ClassGroup[];
  rooms: Room[];
  periods?: AcademicPeriod[];
  visibleSlots?: string[];
  filename?: string;
}

const DAY_SHORT_LABELS: Record<DayOfWeek, string> = {
  Segunda: '2ª Feira',
  Terça: '3ª Feira',
  Quarta: '4ª Feira',
  Quinta: '5ª Feira',
  Sexta: '6ª Feira',
  Sábado: 'Sábado',
};

export async function generateSchedulePrintPdf(options: SchedulePrintPdfOptions): Promise<jsPDF> {
  const {
    title,
    subtitle,
    periodLabel,
    breakNote,
    semesterInfo,
    schedules,
    teachers,
    subjects,
    classes,
    rooms,
    visibleSlots = TIME_SLOTS,
  } = options;

  const logo = await loadUniversityLogo();

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;

  const teacherMap = new Map(teachers.map(t => [t.id, t]));
  const subjectMap = new Map(subjects.map(s => [s.id, s]));
  const classMap = new Map(classes.map(c => [c.id, c]));
  const roomMap = new Map(rooms.map(r => [r.id, r]));

  // Centered institutional header with Universidade Licungo emblem (No signature boxes)
  let headerCursorY = 8.5;
  if (logo) {
    const maxLogoHeight = 13.5;
    const maxLogoWidth = 22;
    const aspectRatio = logo.width / logo.height;
    let logoH = maxLogoHeight;
    let logoW = logoH * aspectRatio;
    if (logoW > maxLogoWidth) {
      logoW = maxLogoWidth;
      logoH = logoW / aspectRatio;
    }
    const logoX = (pageWidth - logoW) / 2;
    doc.addImage(logo.dataUrl, 'PNG', logoX, headerCursorY, logoW, logoH);
    headerCursorY += logoH + 4;
  } else {
    headerCursorY = margin + 4;
  }

  const maxHeaderTextWidth = pageWidth - margin * 2;
  const drawCenteredLines = (
    text: string,
    fontSize: number,
    color: [number, number, number],
    lineHeight: number
  ) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, maxHeaderTextWidth) as string[];
    doc.text(lines, pageWidth / 2, headerCursorY, { align: 'center' });
    headerCursorY += lines.length * lineHeight;
  };

  drawCenteredLines('UNIVERSIDADE LICUNGO', 11, [17, 24, 39], 4.8);
  if (subtitle) {
    drawCenteredLines(subtitle, 9.5, [31, 41, 55], 4.4);
  }
  drawCenteredLines(title, 9.5, [31, 41, 55], 4.6);
  if (periodLabel) {
    drawCenteredLines(periodLabel, 9, [17, 24, 39], 4.5);
  }

  const firstTableStartY = headerCursorY + 1;

  // Day column headers with optional room suffix when unique per day
  const dayHeaders = DAYS_OF_WEEK.map(day => {
    const dayLessons = schedules.filter(s => s.dayOfWeek === day);
    const uniqueRoomIds = Array.from(new Set(dayLessons.map(s => s.roomId).filter(Boolean)));
    if (uniqueRoomIds.length === 1) {
      const rm = roomMap.get(uniqueRoomIds[0]);
      if (rm) return `${DAY_SHORT_LABELS[day]} - ${rm.code || rm.name}`;
    }
    return DAY_SHORT_LABELS[day];
  });

  const head = [['Horas\\dias da Semana', ...dayHeaders]];

  const body: any[] = [];
  for (const slot of visibleSlots) {
    if (slot === '09:30-10:15') {
      body.push([
        {
          content: '09:15 – 09:30',
          styles: { fillColor: [183, 212, 156], textColor: [17, 24, 39], fontStyle: 'bold', halign: 'center' },
        },
        {
          content: 'INTERVALO DA MANHÃ (15 min após o 3.º tempo)',
          colSpan: DAYS_OF_WEEK.length,
          styles: {
            fillColor: [253, 247, 223],
            textColor: [102, 77, 3],
            fontStyle: 'bold',
            halign: 'center',
            fontSize: 7.5,
          },
        },
      ]);
    }
    if (slot === '14:30-15:15') {
      body.push([
        {
          content: '14:15 – 14:30',
          styles: { fillColor: [183, 212, 156], textColor: [17, 24, 39], fontStyle: 'bold', halign: 'center' },
        },
        {
          content: 'INTERVALO DA TARDE (15 min após o 3.º tempo)',
          colSpan: DAYS_OF_WEEK.length,
          styles: {
            fillColor: [253, 247, 223],
            textColor: [102, 77, 3],
            fontStyle: 'bold',
            halign: 'center',
            fontSize: 7.5,
          },
        },
      ]);
    }
    if (slot === '20:30-21:15') {
      body.push([
        {
          content: '20:15 – 20:30',
          styles: { fillColor: [183, 212, 156], textColor: [17, 24, 39], fontStyle: 'bold', halign: 'center' },
        },
        {
          content: 'INTERVALO DA NOITE (15 min após o 3.º tempo)',
          colSpan: DAYS_OF_WEEK.length,
          styles: {
            fillColor: [253, 247, 223],
            textColor: [102, 77, 3],
            fontStyle: 'bold',
            halign: 'center',
            fontSize: 7.5,
          },
        },
      ]);
    }

    const [slotStart] = slot.split('-');
    const row: string[] = [slot.replace('-', ' – ')];

    for (const day of DAYS_OF_WEEK) {
      const cellLessons = schedules.filter(
        s => s.dayOfWeek === day && (s.startTime === slotStart || (s.startTime <= slotStart && s.endTime > slotStart))
      );

      if (cellLessons.length === 0) {
        row.push('');
      } else {
        const text = cellLessons
          .map(lesson => {
            const sub = subjectMap.get(lesson.subjectId);
            const cls = classMap.get(lesson.classId);
            const rm = roomMap.get(lesson.roomId);
            const subjectName = sub?.name || sub?.code || 'Disciplina';
            const subDetail = [rm?.code || rm?.name, cls?.code || cls?.name].filter(Boolean).join(' · ');
            return subDetail ? `${subjectName}\n(${subDetail})` : subjectName;
          })
          .join('\n');
        row.push(text);
      }
    }

    body.push(row);
  }

  autoTable(doc, {
    startY: firstTableStartY,
    head,
    body,
    margin: { left: margin, right: margin, bottom: 14 },
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
      valign: 'middle',
      halign: 'center',
      lineColor: [31, 41, 55],
      lineWidth: 0.25,
      textColor: [17, 24, 39],
    },
    headStyles: {
      fillColor: [183, 212, 156],
      textColor: [17, 24, 39],
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 32, fontStyle: 'bold', halign: 'center', fillColor: [183, 212, 156] },
    },
  });

  // Second table: Disciplina por leccionar | Nome do Docente | CHS
  const grouped = new Map<string, { code: string; name: string; teacher: string; minutes: number }>();
  for (const item of schedules) {
    const sub = subjectMap.get(item.subjectId);
    const tch = teacherMap.get(item.teacherId);
    const key = `${item.subjectId}__${item.teacherId || 'none'}`;
    const [sh, sm] = (item.startTime || '07:00').split(':').map(Number);
    const [eh, em] = (item.endTime || '07:45').split(':').map(Number);
    const mins = Math.max(45, (eh * 60 + em) - (sh * 60 + sm));
    const existing = grouped.get(key);
    if (existing) {
      existing.minutes += mins;
    } else {
      grouped.set(key, {
        code: sub?.code || 'DISC',
        name: sub?.name || 'Disciplina',
        teacher: tch?.name || 'Docente a designar',
        minutes: mins,
      });
    }
  }

  const legendBody = Array.from(grouped.values()).map(item => {
    const tempos = Math.max(1, Math.round(item.minutes / 45));
    return [
      `${item.code} – ${item.name}`,
      item.teacher,
      `${String(tempos).padStart(2, '0')} H/semana`,
    ];
  });

  const firstTableEndY = (doc as any).lastAutoTable?.finalY || (margin + 110);

  if (legendBody.length > 0) {
    autoTable(doc, {
      startY: firstTableEndY + 5,
      head: [['Disciplina por leccionar', 'Nome do Docente', 'CHS']],
      body: legendBody,
      margin: { left: margin, right: margin, bottom: 26 },
      theme: 'grid',
      styles: {
        fontSize: 8,
        cellPadding: 2,
        valign: 'middle',
        lineColor: [31, 41, 55],
        lineWidth: 0.25,
        textColor: [17, 24, 39],
      },
      headStyles: {
        fillColor: [183, 212, 156],
        textColor: [17, 24, 39],
        fontStyle: 'bold',
        fontSize: 8.5,
      },
      columnStyles: {
        0: { halign: 'left' },
        1: { halign: 'left' },
        2: { halign: 'center', fontStyle: 'bold', fillColor: [183, 212, 156], cellWidth: 42 },
      },
    });
  }

  // Bottom Observation Box (No signature boxes)
  const afterLegendY = (doc as any).lastAutoTable?.finalY || firstTableEndY + 10;
  let obsY = afterLegendY + 4;
  if (obsY + 24 > pageHeight) {
    doc.addPage();
    obsY = margin;
  }

  doc.setDrawColor(31, 41, 55);
  doc.setLineWidth(0.3);
  doc.rect(margin, obsY, 130, 18);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(17, 24, 39);
  doc.text('Observação:', margin + 2.5, obsY + 4.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(semesterInfo || '1.º Semestre: 02/03/2026 - 07/08/2026 (16 sem.) | 2.º Semestre: 08/09/2026 - 18/12/2026', margin + 2.5, obsY + 9);
  doc.text('Tempos letivos de 45 minutos.', margin + 2.5, obsY + 13);
  doc.text(breakNote || 'Intervalo de 15 min após o 3.º tempo.', margin + 2.5, obsY + 16.8);

  const emitDate = new Date().toLocaleDateString('pt-PT', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(75, 85, 99);
    const footerLabel = totalPages > 1
      ? `Universidade Licungo • ${emitDate} • Página ${i} de ${totalPages}`
      : `Universidade Licungo • ${emitDate}`;
    doc.text(footerLabel, pageWidth / 2, pageHeight - 5, { align: 'center' });
  }

  return doc;
}

export async function downloadSchedulePrintPdf(options: SchedulePrintPdfOptions): Promise<void> {
  const doc = await generateSchedulePrintPdf(options);
  const safeName = (options.filename || 'horario_universidade_licungo')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .toLowerCase();
  doc.save(`${safeName}.pdf`);
}
