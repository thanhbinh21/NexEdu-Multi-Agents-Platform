import { v4 as uuidv4 } from 'uuid';

const GATEWAY_URL = 'http://127.0.0.1:8000';

async function run() {
  console.log('🚀 KHỞI CHẠY KỊCH BẢN THỬ NGHIỆM TIẾN TRÌNH HỌC TẬP (LEARNING FLOW)...');

  // ==========================================
  // PHẦN I: GIẢNG VIÊN TẠO VÀ XUẤT BẢN KHÓA HỌC
  // ==========================================
  console.log('\n🔐 [INSTRUCTOR] 1. Đăng nhập tài khoản giảng viên...');
  const instLoginRes = await fetch(`${GATEWAY_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'instructor@nexedu.vn',
      password: '12345678'
    })
  });

  const instLoginData = await instLoginRes.json() as any;
  if (!instLoginRes.ok || !instLoginData.success) {
    console.error('❌ Đăng nhập giảng viên thất bại:', instLoginData);
    process.exit(1);
  }

  const instToken = instLoginData.data.accessToken;
  const instHeaders = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${instToken}`
  };
  console.log('✅ Đăng nhập giảng viên thành công!');

  console.log('\n🏷️  [INSTRUCTOR] 2. Lấy danh mục khóa học...');
  const catRes = await fetch(`${GATEWAY_URL}/course/api/categories`);
  const catData = await catRes.json() as any;
  const categoryId = catData.data[0].id;
  console.log(`✅ Lấy danh mục thành công: "${catData.data[0].name}"`);

  console.log('\n📝 [INSTRUCTOR] 3. Tạo khóa học bản nháp (miễn phí)...');
  const courseTitle = `Khóa học thử nghiệm học tập ${Date.now()}`;
  const createRes = await fetch(`${GATEWAY_URL}/course/api/courses`, {
    method: 'POST',
    headers: instHeaders,
    body: JSON.stringify({ title: courseTitle })
  });
  const createData = await createRes.json() as any;
  const courseId = createData.data.id;
  console.log(`✅ Tạo khóa học nháp thành công! ID: ${courseId}`);

  console.log('\n💾 [INSTRUCTOR] 4. Cấu hình thông tin cơ bản...');
  await fetch(`${GATEWAY_URL}/course/api/courses/${courseId}`, {
    method: 'PUT',
    headers: instHeaders,
    body: JSON.stringify({
      title: courseTitle,
      categoryId,
      level: 'BEGINNER'
    })
  });

  console.log('\n💾 [INSTRUCTOR] 5. Lưu mô tả và đặt giá miễn phí (0đ)...');
  await fetch(`${GATEWAY_URL}/course/api/courses/${courseId}`, {
    method: 'PUT',
    headers: instHeaders,
    body: JSON.stringify({
      description: 'Mô tả khóa học thử nghiệm học tập chi tiết dài hơn 10 ký tự.',
      thumbnail: 'http://127.0.0.1:8000/media/api/media/file/test-thumbnail.jpeg',
      price: 0 // FREE
    })
  });

  console.log('\n📂 [INSTRUCTOR] 6. Tạo chương học mới...');
  const chapterRes = await fetch(`${GATEWAY_URL}/course/api/courses/${courseId}/chapters`, {
    method: 'POST',
    headers: instHeaders,
    body: JSON.stringify({ title: 'Chương 1: Bắt đầu học tập' })
  });
  const chapterData = await chapterRes.json() as any;
  const chapterId = chapterData.data.id;

  console.log('\n📄 [INSTRUCTOR] 7. Tạo bài học mới...');
  const lessonRes = await fetch(`${GATEWAY_URL}/course/api/courses/${courseId}/chapters/${chapterId}/lessons`, {
    method: 'POST',
    headers: instHeaders,
    body: JSON.stringify({
      title: 'Bài 1: Hướng dẫn cài đặt môi trường',
      isFree: true
    })
  });
  const lessonData = await lessonRes.json() as any;
  const lessonId = lessonData.data.id;

  console.log('\n📄 [INSTRUCTOR] 8. Xuất bản bài học...');
  await fetch(`${GATEWAY_URL}/course/api/courses/${courseId}/chapters/${chapterId}/lessons/${lessonId}`, {
    method: 'PUT',
    headers: instHeaders,
    body: JSON.stringify({ isPublished: true })
  });

  console.log('\n🚀 [INSTRUCTOR] 9. Xuất bản khóa học...');
  const publishRes = await fetch(`${GATEWAY_URL}/course/api/courses/${courseId}/publish`, {
    method: 'POST',
    headers: instHeaders,
    body: JSON.stringify({
      thumbnail: 'http://127.0.0.1:8000/media/api/media/file/test-thumbnail.jpeg'
    })
  });
  const publishData = await publishRes.json() as any;
  const slug = publishData.data.slug;
  console.log(`✅ Xuất bản khóa học thành công! Slug: ${slug}`);

  // ==========================================
  // PHẦN II: HỌC VIÊN ĐĂNG NHẬP VÀ TRẢI NGHIỆM HỌC
  // ==========================================
  console.log('\n🔐 [STUDENT] 1. Đăng nhập tài khoản học viên...');
  const studLoginRes = await fetch(`${GATEWAY_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'student@nexedu.vn',
      password: '12345678'
    })
  });

  const studLoginData = await studLoginRes.json() as any;
  if (!studLoginRes.ok || !studLoginData.success) {
    console.error('❌ Đăng nhập học viên thất bại:', studLoginData);
    process.exit(1);
  }

  const studToken = studLoginData.data.accessToken;
  const studHeaders = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${studToken}`
  };
  console.log('✅ Đăng nhập học viên thành công!');

  console.log('\n🔍 [STUDENT] 2. Kiểm tra thông tin khóa học trước khi ghi danh...');
  const detailRes = await fetch(`${GATEWAY_URL}/course/api/courses/${slug}`);
  const detailData = await detailRes.json() as any;
  if (!detailRes.ok || !detailData.success) {
    console.error('❌ Không xem được chi tiết khóa học:', detailData);
    process.exit(1);
  }
  console.log(`✅ Lấy chi tiết khóa học thành công! Trạng thái: ${detailData.data.status}`);

  console.log('\n⚡ [STUDENT] 3. Ghi danh (Enroll) vào khóa học...');
  const enrollRes = await fetch(`${GATEWAY_URL}/learning/api/courses/${courseId}/enroll`, {
    method: 'POST',
    headers: studHeaders
  });
  const enrollData = await enrollRes.json() as any;
  if (!enrollRes.ok || !enrollData.success) {
    console.error('❌ Ghi danh khóa học thất bại:', enrollData);
    process.exit(1);
  }
  console.log('✅ Ghi danh thành công!');

  console.log('\n📊 [STUDENT] 4. Kiểm tra trạng thái ghi danh...');
  const statusRes = await fetch(`${GATEWAY_URL}/learning/api/courses/${courseId}/enrollment-status`, {
    headers: studHeaders
  });
  const statusData = await statusRes.json() as any;
  console.log(`✅ Trạng thái ghi danh: Enrolled=${statusData.data.enrolled}, Ngày ghi danh=${statusData.data.enrolledAt}`);

  console.log('\n📖 [STUDENT] 5. Lấy dữ liệu học tập (Chapters, Lessons & Progress)...');
  const learnRes = await fetch(`${GATEWAY_URL}/learning/api/learn/${courseId}`, {
    headers: studHeaders
  });
  const learnData = await learnRes.json() as any;
  if (!learnRes.ok || !learnData.success) {
    console.error('❌ Không lấy được dữ liệu học tập:', learnData);
    process.exit(1);
  }
  console.log(`✅ Lấy dữ liệu thành công! Tiến trình: ${learnData.data.progressPercent}% (${learnData.data.completedLessons}/${learnData.data.totalLessons} bài học)`);

  console.log('\n🎓 [STUDENT] 6. Đánh dấu bài học là hoàn thành (Complete Lesson)...');
  const completeRes = await fetch(`${GATEWAY_URL}/learning/api/lessons/${lessonId}/complete`, {
    method: 'POST',
    headers: studHeaders
  });
  const completeData = await completeRes.json() as any;
  if (!completeRes.ok || !completeData.success) {
    console.error('❌ Hoàn thành bài học thất bại:', completeData);
    process.exit(1);
  }
  console.log(`✅ Hoàn thành bài học thành công! Trạng thái khóa học hoàn thành: ${completeData.data.courseCompleted}, Tiến trình: ${completeData.data.progressPercent}%`);

  console.log('\n📈 [STUDENT] 7. Kiểm tra lại danh sách tiến trình bài học...');
  const progressRes = await fetch(`${GATEWAY_URL}/learning/api/courses/${courseId}/progress`, {
    headers: studHeaders
  });
  const progressData = await progressRes.json() as any;
  console.log('✅ Danh sách tiến trình bài học:', progressData.data);

  console.log('\n🎒 [STUDENT] 8. Xem danh sách các khóa học đã ghi danh của tôi...');
  const myEnrollRes = await fetch(`${GATEWAY_URL}/learning/api/my-enrollments`, {
    headers: studHeaders
  });
  const myEnrollData = await myEnrollRes.json() as any;
  if (!myEnrollRes.ok || !myEnrollData.success) {
    console.error('❌ Lấy danh sách khóa học thất bại:', myEnrollData);
    process.exit(1);
  }
  const myCourse = myEnrollData.data.find((c: any) => c.id === courseId);
  console.log('\n🎉 THÔNG TIN TIẾN TRÌNH HỌC TẬP HIỆN TẠI:');
  if (myCourse) {
    console.log(`- Tên khóa học: "${myCourse.title}"`);
    console.log(`- Tiến trình học: ${myCourse.progressPercent}%`);
    console.log(`- Số bài đã hoàn thành: ${myCourse.completedLessons}/${myCourse.totalLessons}`);
    console.log(`- Lần truy cập cuối: ${myCourse.lastAccessedAt}`);
  } else {
    console.log('❌ Không tìm thấy khóa học trong danh sách của tôi!');
  }

  console.log('\n🌟 KỊCH BẢN THỬ NGHIỆM TIẾN TRÌNH HỌC TẬP (LEARNING FLOW) ĐÃ HOÀN THÀNH THÀNH CÔNG!');
}

run().catch((e) => {
  console.error('Fatal error:', e);
  process.exit(1);
});
