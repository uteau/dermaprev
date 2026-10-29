import lesion1 from "@/assets/lesion-1.jpg";
import lesion2 from "@/assets/lesion-2.jpg";
import lesion3 from "@/assets/lesion-3.jpg";

export type Risk = "bajo" | "moderado" | "alto";
export type ChatStatus = "activa" | "seguimiento" | "cerrada";

export interface AbcdeItem {
  key: "A" | "B" | "C" | "D" | "E";
  label: string;
  value: string;
  flag: boolean;
}

export interface DiagnosisResult {
  risk: Risk;
  headline: string;
  summary: string;
  probabilities: { label: string; value: number }[];
  abcde: AbcdeItem[];
  recommendation: string;
}

export type Message =
  | { id: string; role: "user"; kind: "photo"; image: string; caption?: string; time: string }
  | { id: string; role: "user" | "assistant"; kind: "text"; text: string; time: string }
  | {
      id: string;
      role: "assistant";
      kind: "question";
      question: string;
      hint?: string;
      options: string[];
      answer?: string;
      time: string;
    }
  | { id: string; role: "assistant"; kind: "result"; image: string; result: DiagnosisResult; time: string };

export interface Chat {
  id: string;
  title: string;
  bodyPart: string;
  image: string;
  risk: Risk;
  status: ChatStatus;
  updated: string;
  dateLabel: string;
  lastMessage: string;
  unread?: number;
  messages: Message[];
}

export const RISK_LABEL: Record<Risk, string> = {
  bajo: "Riesgo bajo",
  moderado: "Riesgo moderado",
  alto: "Riesgo alto",
};

export const STATUS_LABEL: Record<ChatStatus, string> = {
  activa: "Activa",
  seguimiento: "En seguimiento",
  cerrada: "Cerrada",
};

export const QUESTIONS: { question: string; hint?: string; options: string[] }[] = [
  {
    question: "¿En qué zona del cuerpo está la lesión?",
    options: ["Cara o cuello", "Tronco / espalda", "Brazos o manos", "Piernas o pies"],
  },
  {
    question: "¿Desde cuándo la notas?",
    options: ["Menos de 1 mes", "1 a 12 meses", "Más de 1 año", "Desde siempre"],
  },
  {
    question: "¿Ha cambiado de tamaño, forma o color recientemente?",
    hint: "La evolución es uno de los signos más importantes.",
    options: ["Sí", "No", "No estoy seguro"],
  },
  {
    question: "¿Presenta alguno de estos síntomas?",
    options: ["Picor", "Sangrado", "Dolor", "Ninguno"],
  },
];

export function buildResult(answers: string[]): DiagnosisResult {
  const changed = answers[2] === "Sí";
  const bleeding = answers[3] === "Sangrado";
  const recent = answers[1] === "Menos de 1 mes" || answers[1] === "1 a 12 meses";
  const score = (changed ? 2 : 0) + (bleeding ? 2 : 0) + (recent ? 1 : 0);
  const risk: Risk = score >= 3 ? "alto" : score >= 1 ? "moderado" : "bajo";

  const map: Record<Risk, DiagnosisResult> = {
    alto: {
      risk: "alto",
      headline: "Características compatibles con melanoma",
      summary:
        "La imagen muestra asimetría y variación de color, y describes cambios recientes. Es importante que un dermatólogo la evalúe pronto.",
      probabilities: [
        { label: "Melanoma", value: 58 },
        { label: "Nevus atípico", value: 27 },
        { label: "Queratosis seborreica", value: 10 },
        { label: "Nevus benigno", value: 5 },
      ],
      abcde: abcde([true, true, true, true, changed]),
      recommendation: "Agenda una consulta con dermatología en los próximos 7 a 14 días.",
    },
    moderado: {
      risk: "moderado",
      headline: "Lesión atípica, requiere evaluación",
      summary:
        "Algunos rasgos se salen de lo habitual. No es motivo de alarma, pero conviene una revisión profesional.",
      probabilities: [
        { label: "Nevus atípico", value: 46 },
        { label: "Carcinoma basocelular", value: 22 },
        { label: "Nevus benigno", value: 20 },
        { label: "Melanoma", value: 12 },
      ],
      abcde: abcde([true, false, true, false, changed]),
      recommendation: "Pide una cita con dermatología en las próximas 4 semanas.",
    },
    bajo: {
      risk: "bajo",
      headline: "Apariencia de lunar benigno",
      summary:
        "Bordes regulares, color uniforme y sin cambios recientes. Sigue observándolo y repite la foto en 3 meses.",
      probabilities: [
        { label: "Nevus benigno", value: 84 },
        { label: "Queratosis seborreica", value: 9 },
        { label: "Nevus atípico", value: 5 },
        { label: "Melanoma", value: 2 },
      ],
      abcde: abcde([false, false, false, false, false]),
      recommendation: "Autoexamen mensual y nueva foto de control en 3 meses.",
    },
  };
  return map[risk];
}

function abcde(flags: [boolean, boolean, boolean, boolean, boolean]): AbcdeItem[] {
  return [
    { key: "A", label: "Asimetría", value: flags[0] ? "Asimétrica" : "Simétrica", flag: flags[0] },
    { key: "B", label: "Bordes", value: flags[1] ? "Irregulares" : "Regulares", flag: flags[1] },
    { key: "C", label: "Color", value: flags[2] ? "Varios tonos" : "Uniforme", flag: flags[2] },
    { key: "D", label: "Diámetro", value: flags[3] ? "> 6 mm" : "< 6 mm", flag: flags[3] },
    { key: "E", label: "Evolución", value: flags[4] ? "Con cambios" : "Estable", flag: flags[4] },
  ];
}

export const SAMPLE_IMAGE = lesion1;

export const CHATS: Chat[] = [
  {
    id: "espalda-alta",
    title: "Lunar en espalda alta",
    bodyPart: "Tronco / espalda",
    image: lesion2,
    risk: "alto",
    status: "activa",
    updated: "10:42",
    dateLabel: "Hoy",
    lastMessage: "Te recomiendo agendar con dermatología en 7 a 14 días.",
    unread: 1,
    messages: [
      { id: "m1", role: "user", kind: "photo", image: lesion2, caption: "Me lo vio mi pareja, creo que antes era más pequeño.", time: "10:31" },
      { id: "m2", role: "assistant", kind: "text", text: "Gracias. La imagen tiene buena nitidez y luz. Para afinar el análisis, te haré unas preguntas breves.", time: "10:31" },
      { id: "m3", role: "assistant", kind: "question", ...question(0), answer: "Tronco / espalda", time: "10:32" },
      { id: "m4", role: "assistant", kind: "question", ...question(1), answer: "1 a 12 meses", time: "10:33" },
      { id: "m5", role: "assistant", kind: "question", ...question(2), answer: "Sí", time: "10:34" },
      { id: "m6", role: "assistant", kind: "question", ...question(3), answer: "Picor", time: "10:35" },
      { id: "m7", role: "assistant", kind: "result", image: lesion2, result: buildResult(["Tronco / espalda", "1 a 12 meses", "Sí", "Picor"]), time: "10:36" },
      { id: "m8", role: "user", kind: "text", text: "¿Es urgente? ¿Debo ir a urgencias?", time: "10:40" },
      { id: "m9", role: "assistant", kind: "text", text: "No es una urgencia médica, pero sí conviene no postergarlo. Te recomiendo agendar con dermatología en 7 a 14 días. Si sangra de forma espontánea o crece rápido, adelanta la consulta.", time: "10:42" },
    ],
  },
  {
    id: "nariz",
    title: "Bulto en costado de la nariz",
    bodyPart: "Cara o cuello",
    image: lesion3,
    risk: "moderado",
    status: "seguimiento",
    updated: "Ayer",
    dateLabel: "Ayer",
    lastMessage: "Te recordaré tomar una nueva foto en 2 semanas.",
    messages: [
      { id: "n1", role: "user", kind: "photo", image: lesion3, caption: "Tiene un brillo raro y no se cura.", time: "18:02" },
      { id: "n2", role: "assistant", kind: "text", text: "Recibido. Veo una lesión rosada con superficie brillante. Te haré algunas preguntas.", time: "18:02" },
      { id: "n3", role: "assistant", kind: "question", ...question(0), answer: "Cara o cuello", time: "18:03" },
      { id: "n4", role: "assistant", kind: "question", ...question(1), answer: "Más de 1 año", time: "18:03" },
      { id: "n5", role: "assistant", kind: "question", ...question(2), answer: "No estoy seguro", time: "18:04" },
      { id: "n6", role: "assistant", kind: "question", ...question(3), answer: "Sangrado", time: "18:04" },
      { id: "n7", role: "assistant", kind: "result", image: lesion3, result: buildResult(["Cara o cuello", "Más de 1 año", "No estoy seguro", "Sangrado"]), time: "18:05" },
      { id: "n8", role: "assistant", kind: "text", text: "Te recordaré tomar una nueva foto en 2 semanas.", time: "18:06" },
    ],
  },
  {
    id: "antebrazo",
    title: "Lunar antebrazo izquierdo",
    bodyPart: "Brazos o manos",
    image: lesion1,
    risk: "bajo",
    status: "seguimiento",
    updated: "12 oct",
    dateLabel: "12 de octubre",
    lastMessage: "Todo se ve estable. Próximo control: 12 de enero.",
    messages: [
      { id: "a1", role: "user", kind: "photo", image: lesion1, caption: "Control trimestral del lunar del brazo.", time: "09:15" },
      { id: "a2", role: "assistant", kind: "question", ...question(0), answer: "Brazos o manos", time: "09:15" },
      { id: "a3", role: "assistant", kind: "question", ...question(1), answer: "Desde siempre", time: "09:16" },
      { id: "a4", role: "assistant", kind: "question", ...question(2), answer: "No", time: "09:16" },
      { id: "a5", role: "assistant", kind: "question", ...question(3), answer: "Ninguno", time: "09:17" },
      { id: "a6", role: "assistant", kind: "result", image: lesion1, result: buildResult(["Brazos o manos", "Desde siempre", "No", "Ninguno"]), time: "09:17" },
      { id: "a7", role: "assistant", kind: "text", text: "Todo se ve estable. Próximo control: 12 de enero.", time: "09:18" },
    ],
  },
  {
    id: "antebrazo-julio",
    title: "Primer control antebrazo",
    bodyPart: "Brazos o manos",
    image: lesion1,
    risk: "bajo",
    status: "cerrada",
    updated: "8 jul",
    dateLabel: "8 de julio",
    lastMessage: "Consulta cerrada. Se creó un seguimiento.",
    messages: [
      { id: "j1", role: "user", kind: "photo", image: lesion1, time: "20:40" },
      { id: "j2", role: "assistant", kind: "question", ...question(2), answer: "No", time: "20:41" },
      { id: "j3", role: "assistant", kind: "result", image: lesion1, result: buildResult(["Brazos o manos", "Desde siempre", "No", "Ninguno"]), time: "20:42" },
      { id: "j4", role: "assistant", kind: "text", text: "Consulta cerrada. Se creó un seguimiento.", time: "20:43" },
    ],
  },
];

export function getChat(id: string) {
  return CHATS.find((c) => c.id === id);
}

export function question(i: number) {
  const q = QUESTIONS[i];
  if (!q) throw new Error(`Pregunta ${i} no existe`);
  return q;
}
