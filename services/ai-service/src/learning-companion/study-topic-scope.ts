import { extractCareerMentions } from '@lms/types';

export function cleanStudyAgendaGoal(goal: string): string {
  const numberWords = '(?:\\d+(?:[.,]\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|một|mốt|hai|ba|bốn|tư|năm|lăm|sáu|bảy|tám|chín|mười(?:\\s+(?:một|hai|ba|bốn|tư|năm|lăm|sáu|bảy|tám|chín))?|hai\\s+mươi)';
  const topic = goal.match(/\nClarification answer for TOPIC: ([^\n]+)/u)?.[1];
  return (topic ?? goal).normalize('NFKC')
    .replace(/^(?:hãy\s+)?(?:tạo|mở|bắt đầu|cho|soạn|làm)(?:\s+cho)?(?:\s+(?:tôi|mình|em))?\s+(?=(?:(?:một|1)\s+)?(?:phiên|bài|buổi|bộ|quiz|trắc nghiệm|\d+\s+câu))/iu, '')
    .replace(/^(?:(?:một|1)\s+)?(?:phiên|bài|buổi|bộ)\s+(?:ôn tập|luyện tập|trắc nghiệm|kiểm tra kiến thức)\s*/iu, '')
    .replace(/(?:bằng tiếng (?:Việt|Anh)|in (?:Vietnamese|English))[\s.!?]*$/iu, '')
    .replace(/```[\s\S]*?```/gu, ' ').replace(/`[^`]*`/gu, ' ')
    .replace(/^\s*(?:please\s+)?(?:give|generate|create|ask)\s+me\s+/iu, '')
    .replace(new RegExp(`(?:^|[,;\\s])(?:${numberWords})\\s+(?:chủ\\s+đề|topics?)\\s*[,;]?\\s*mỗi\\s+(?:chủ\\s+đề|topic)\\s+(?:${numberWords})\\s+câu(?:\\s+hỏi)?(?=$|[^\\p{L}\\p{N}])`, 'giu'), ' ')
    .replace(/(?:mỗi\s+lần\s+(?:một|1)\s+câu(?:\s+hỏi)?|(?:ask\s+(?:me\s+)?)?(?:one|a|1)\s+question\s+(?:at\s+a\s+time|per\s+(?:turn|message)))/giu, ' ')
    .replace(new RegExp(`(?:^|[,;\\s])(?:${numberWords})\\s+câu(?:\\s+hỏi)?(?:\\s+trắc\\s+nghiệm)?(?=$|[^\\p{L}\\p{N}])`, 'giu'), ' ')
    .replace(new RegExp(`(?:^|[,;\\s])(?:${numberWords})\\s+(?:(?:multiple[- ]choice|MCQ)\\s+)?(?:questions?|quizzes?)(?=$|[^\\p{L}\\p{N}])`, 'giu'), ' ')
    .replace(/\b(?:with|using|với|cùng)\s+(?:the\s+)?study\s+coach\b/giu, ' ')
    .replace(/^\s*(?:please\s+)?(?:ôn\s+tập|luyện\s+tập|review|practice|study|quiz|test)(?:\s+me)?\s+(?:(?:on|about|về)\s+)?/iu, '')
    .replace(/^\s*(?:on|about|về)\s+/iu, '')
    .replace(/\b(?:in|for)\s+\d+\s+minutes?\b/giu, ' ')
    .replace(/(?:ôn\s+)?\d+\s*(?:phút|minutes?)/giu, ' ')
    .replace(/[,;]\s*(?:do not|don't|never|không|đừng)\s+(?:show|reveal|give|hiện|đưa|tiết lộ)\s+(?:the\s+)?(?:answers?|đáp án)(?:\s+(?:before|until|trước khi)[^,;]*)?\.?\s*$/iu, '')
    .replace(/[,:;!?]+|\.(?=\s|$)/gu, ' ')
    .replace(/\s+(?:with|using|với|cùng|and|và)\s*$/iu, '')
    .replace(/\s+/gu, ' ').trim();
}

// Match a request consisting entirely of exercise instructions, never a topic substring.
export function needsStudyTopic(goal: string): boolean {
  if (/["\x60][^"\x60]+["\x60]/u.test(goal)) return false;
  const rest = cleanStudyAgendaGoal(goal).normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/gu, 'd').toLowerCase();
  return /^(?:(?:hay|ban|giup|tao|cho|minh|toi|em|muon|can|bat dau|mo|mot|phien|bai|buoi|bo|on tap|luyen tap|kiem tra kien thuc|trac nghiem|cau hoi|ve|chu de|gom|voi|co ban|nang cao|please|create|start|generate|give|me|a|an|study|coach|practice|review|quiz|session|test|on|about|with|questions?|multiple choice|mcq|the|this|that|topic|nay|do|tren|vua roi|noi dung|1)(?:\s+|$))*$/u.test(rest);
}

// A catalog miss is never evidence against a topic. Limit local refusals to explicit
// non-technical requests. Main assesses the overall intent in its normal decision.
export function outsideLearningScope(goal: string): boolean {
  const text = goal.normalize('NFC').toLowerCase();
  if (!/(?:^|[\s:])(?:cách (?:làm bánh|nấu ăn|nấu món|trang điểm)|công thức (?:nấu|làm bánh)|bói (?:toán|tình duyên)|tử vi (?:hôm nay|tuần này)|how to (?:bake a cake|cook dinner)|baking a cake)(?:\s|[,.?!]|$)/u.test(text)) return false;
  if (/(?:lập trình|thuật toán|ứng dụng|phần mềm|thiết kế|công nghệ|cơ sở dữ liệu|học máy|mô hình|\b(?:web\w*|app|database|software|api|code|ai|algorithm|programming)\b)/iu.test(text)) return false;
  return !extractCareerMentions([{ kind: 'GOAL', text }], undefined, 2).length;
}
