import '../lib/load-env.js';
import { PrismaClient } from '../generated/prisma/index.js';

const prisma = new PrismaClient();

const domains = [
  { key: 'WEB_FOUNDATIONS', name: 'Web foundations', description: 'Nền tảng web, JavaScript và UI.', order: 1 },
  { key: 'BACKEND_SYSTEMS', name: 'Backend systems', description: 'API, dữ liệu và service workflow.', order: 2 },
  { key: 'DELIVERY_QUALITY', name: 'Delivery & quality', description: 'Testing, vận hành và chất lượng phần mềm.', order: 3 },
  { key: 'CAREER_PRACTICE', name: 'Career practice', description: 'Bài tập chuyển hóa skill thành evidence.', order: 4 },
];

const skills = [
  { key: 'HTML_CSS_FOUNDATIONS', name: 'HTML & CSS foundations', domain: 'WEB_FOUNDATIONS', prerequisiteKeys: [] },
  { key: 'JAVASCRIPT_CORE', name: 'JavaScript core', domain: 'WEB_FOUNDATIONS', prerequisiteKeys: ['HTML_CSS_FOUNDATIONS'] },
  { key: 'REACT_UI', name: 'React UI development', domain: 'WEB_FOUNDATIONS', prerequisiteKeys: ['JAVASCRIPT_CORE'] },
  { key: 'NEXT_APPLICATIONS', name: 'Next.js applications', domain: 'WEB_FOUNDATIONS', prerequisiteKeys: ['REACT_UI'] },
  { key: 'NODE_SERVICES', name: 'Node.js services', domain: 'BACKEND_SYSTEMS', prerequisiteKeys: ['JAVASCRIPT_CORE'] },
  { key: 'API_DESIGN', name: 'API design', domain: 'BACKEND_SYSTEMS', prerequisiteKeys: ['NODE_SERVICES'] },
  { key: 'DATA_PERSISTENCE', name: 'Data persistence', domain: 'BACKEND_SYSTEMS', prerequisiteKeys: ['API_DESIGN'] },
  { key: 'TESTING_QUALITY', name: 'Testing & quality', domain: 'DELIVERY_QUALITY', prerequisiteKeys: ['API_DESIGN'] },
  { key: 'PRACTICAL_COMMUNICATION', name: 'Practical communication', domain: 'CAREER_PRACTICE', prerequisiteKeys: [] },
];

function chooseSkills(title: string): string[] {
  const normalized = title.toLowerCase();
  if (normalized.includes('react')) return ['REACT_UI'];
  if (normalized.includes('next')) return ['NEXT_APPLICATIONS'];
  if (normalized.includes('node')) return ['NODE_SERVICES', 'API_DESIGN'];
  if (normalized.includes('html') || normalized.includes('css')) return ['HTML_CSS_FOUNDATIONS'];
  if (normalized.includes('sql') || normalized.includes('database') || normalized.includes('data')) return ['DATA_PERSISTENCE'];
  if (normalized.includes('test') || normalized.includes('quality')) return ['TESTING_QUALITY'];
  return ['JAVASCRIPT_CORE'];
}

async function main(): Promise<void> {
  const domainRows = new Map<string, string>();
  for (const domain of domains) {
    const row = await prisma.skillDomain.upsert({ where: { key: domain.key }, update: domain, create: domain });
    domainRows.set(domain.key, row.id);
  }

  for (const [order, skill] of skills.entries()) {
    await prisma.skill.upsert({
      where: { key: skill.key },
      update: { name: skill.name, domainId: domainRows.get(skill.domain)!, prerequisiteKeys: skill.prerequisiteKeys, order: order + 1 },
      create: { key: skill.key, name: skill.name, domainId: domainRows.get(skill.domain)!, prerequisiteKeys: skill.prerequisiteKeys, order: order + 1 },
    });
  }

  const courses = await prisma.course.findMany({ where: { status: 'PUBLISHED' }, orderBy: { createdAt: 'asc' }, take: 12, select: { id: true, title: true, instructorId: true } });
  for (const course of courses) {
    const courseSkills = chooseSkills(course.title);
    for (const skillKey of courseSkills) {
      const skill = await prisma.skill.findUniqueOrThrow({ where: { key: skillKey }, select: { id: true } });
      await prisma.courseSkill.upsert({
        where: { courseId_skillId_relationType: { courseId: course.id, skillId: skill.id, relationType: 'OUTCOME' } },
        update: { level: 'FOUNDATIONAL', evidenceTypes: ['LESSON_COMPLETION', 'ASSESSMENT_PASS', 'PRACTICAL_TASK'] },
        create: { courseId: course.id, skillId: skill.id, relationType: 'OUTCOME', level: 'FOUNDATIONAL', evidenceTypes: ['LESSON_COMPLETION', 'ASSESSMENT_PASS', 'PRACTICAL_TASK'] },
      });
    }
    const freshness = await prisma.contentFreshnessRecord.findFirst({ where: { courseId: course.id, lessonId: null }, select: { id: true } });
    const freshnessData = { ownerId: course.instructorId, status: 'NEEDS_REVIEW', technologyVersion: 'UNVERIFIED_BASELINE', changeNote: 'Seed metadata; Instructor cần review trước pilot.' };
    if (freshness) {
      await prisma.contentFreshnessRecord.update({ where: { id: freshness.id }, data: freshnessData });
    } else {
      await prisma.contentFreshnessRecord.create({ data: { courseId: course.id, ...freshnessData } });
    }
  }

  const pathSeeds = [
    { key: 'FOUNDATION_WEB_V1', goalId: 'FOUNDATION', title: 'Nền tảng Web thực hành', description: 'Sequence từ nền tảng đến một sản phẩm nhỏ.', courses: courses.slice(0, 3) },
    { key: 'INTERVIEW_ENGINEER_V1', goalId: 'INTERVIEW', title: 'Chuẩn bị phỏng vấn kỹ thuật', description: 'Ôn skill core, API reasoning và tạo evidence thực hành.', courses: courses.slice(0, 4) },
    { key: 'TECH_UPDATE_STACK_V1', goalId: 'TECHNOLOGY_UPDATE', title: 'Cập nhật stack JavaScript', description: 'Một sequence ngắn để cập nhật công nghệ có thể áp dụng.', courses: courses.slice(0, 2) },
  ];
  for (const seed of pathSeeds) {
    if (seed.courses.length === 0) continue;
    const topicKey = seed.key === 'FOUNDATION_WEB_V1'
      ? 'web-foundations'
      : seed.key === 'INTERVIEW_ENGINEER_V1'
        ? 'technical-interview'
        : 'javascript-updates';
    const path = await prisma.learningPath.upsert({
      where: { key: seed.key },
      update: { goalId: seed.goalId, topicKey, title: seed.title, description: seed.description, status: 'PUBLISHED', ownerId: seed.courses[0].instructorId },
      create: { key: seed.key, goalId: seed.goalId, topicKey, title: seed.title, description: seed.description, status: 'PUBLISHED', ownerId: seed.courses[0].instructorId },
    });
    await prisma.learningPathItem.deleteMany({ where: { pathId: path.id } });
    for (const [index, course] of seed.courses.entries()) {
      const skillKeys = chooseSkills(course.title);
      const prerequisites = index === 0 ? [] : chooseSkills(seed.courses[index - 1].title);
      await prisma.learningPathItem.create({
        data: {
          pathId: path.id,
          courseId: course.id,
          order: index + 1,
          purpose: index === 0 ? 'Build baseline skill' : 'Apply and extend the previous skill',
          skillKeys,
          prerequisiteKeys: prerequisites,
          outcomes: [`Có thể giải thích và áp dụng ${skillKeys.join(', ')}`],
          evidenceMapping: ['LESSON_COMPLETION', 'ASSESSMENT_PASS', 'PRACTICAL_TASK'],
        },
      });
    }
  }

  console.log(JSON.stringify({ domains: domains.length, skills: skills.length, publishedCourses: courses.length, paths: pathSeeds.filter((seed) => seed.courses.length > 0).length }));
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
