import { v4 as uuidv4 } from 'uuid';

const GATEWAY_URL = 'http://127.0.0.1:8000';

async function run() {
  console.log('🚀 KHỞI CHẠY KỊCH BẢN THỬ NGHIỆM TẠO VÀ XUẤT BẢN KHÓA HỌC...');

  // 1. Đăng nhập với tài khoản giảng viên
  console.log('\n🔐 1. Đăng nhập tài khoản giảng viên...');
  const loginRes = await fetch(`${GATEWAY_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'instructor@nexedu.vn',
      password: '12345678'
    })
  });

  const loginData = await loginRes.json() as any;
  if (!loginRes.ok || !loginData.success) {
    console.error('❌ Đăng nhập thất bại:', loginData);
    process.exit(1);
  }

  const token = loginData.data.accessToken;
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };
  console.log('✅ Đăng nhập thành công! Token:', token.slice(0, 15) + '...');

  // 2. Lấy danh mục hợp lệ
  console.log('\n🏷️  2. Lấy danh mục khóa học...');
  const catRes = await fetch(`${GATEWAY_URL}/course/api/categories`);
  const catData = await catRes.json() as any;
  if (!catRes.ok || !catData.success || !catData.data.length) {
    console.error('❌ Không lấy được danh mục:', catData);
    process.exit(1);
  }
  const categoryId = catData.data[0].id;
  console.log(`✅ Lấy danh mục thành công: "${catData.data[0].name}" (${categoryId})`);

  // 3. Tạo khóa học mới (Draft)
  console.log('\n📝 3. Tạo khóa học bản nháp...');
  const courseTitle = `Khóa học thử nghiệm tự động ${Date.now()}`;
  const createRes = await fetch(`${GATEWAY_URL}/course/api/courses`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ title: courseTitle })
  });
  const createData = await createRes.json() as any;
  if (!createRes.ok || !createData.success) {
    console.error('❌ Không tạo được khóa học:', createData);
    process.exit(1);
  }
  const courseId = createData.data.id;
  console.log(`✅ Tạo khóa học thành công! ID: ${courseId}`);

  // 4. Lưu thông tin Bước 1 (Title, categoryId, level)
  console.log('\n💾 4. Lưu thông tin Bước 1 (Cấu hình cơ bản)...');
  const updateRes1 = await fetch(`${GATEWAY_URL}/course/api/courses/${courseId}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      title: courseTitle,
      categoryId,
      level: 'BEGINNER'
    })
  });
  const updateData1 = await updateRes1.json() as any;
  if (!updateRes1.ok || !updateData1.success) {
    console.error('❌ Không lưu được Bước 1:', updateData1);
    process.exit(1);
  }
  console.log('✅ Lưu Bước 1 thành công!');

  // 5. Lưu thông tin Bước 2 (Description, price, thumbnail)
  console.log('\n💾 5. Lưu thông tin Bước 2 (Mô tả, giá, ảnh bìa)...');
  const updateRes2 = await fetch(`${GATEWAY_URL}/course/api/courses/${courseId}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      description: 'Mô tả khóa học thử nghiệm có độ dài hơn 10 ký tự.',
      thumbnail: 'http://127.0.0.1:8000/media/api/media/file/test-thumbnail.jpeg',
      price: 199000 // PAID
    })
  });
  const updateData2 = await updateRes2.json() as any;
  if (!updateRes2.ok || !updateData2.success) {
    console.error('❌ Không lưu được Bước 2:', updateData2);
    process.exit(1);
  }
  console.log('✅ Lưu Bước 2 thành công!');

  // 6. Tạo chương học (Chapter)
  console.log('\n📂 6. Tạo chương học mới...');
  const chapterRes = await fetch(`${GATEWAY_URL}/course/api/courses/${courseId}/chapters`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ title: 'Chương 1: Giới thiệu khóa học' })
  });
  const chapterData = await chapterRes.json() as any;
  if (!chapterRes.ok || !chapterData.success) {
    console.error('❌ Không tạo được chương học:', chapterData);
    process.exit(1);
  }
  const chapterId = chapterData.data.id;
  console.log(`✅ Tạo chương học thành công! ID: ${chapterId}`);

  // 7. Tạo bài học (Lesson)
  console.log('\n📄 7. Tạo bài học mới...');
  const lessonRes = await fetch(`${GATEWAY_URL}/course/api/courses/${courseId}/chapters/${chapterId}/lessons`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Bài 1: Tổng quan và hướng dẫn học tập',
      isFree: true
    })
  });
  const lessonData = await lessonRes.json() as any;
  if (!lessonRes.ok || !lessonData.success) {
    console.error('❌ Không tạo được bài học:', lessonData);
    process.exit(1);
  }
  const lessonId = lessonData.data.id;
  console.log(`✅ Tạo bài học thành công! ID: ${lessonId}`);

  // 7.5 Xuất bản bài học
  console.log('\n📄 7.5 Xuất bản bài học...');
  const publishLessonRes = await fetch(`${GATEWAY_URL}/course/api/courses/${courseId}/chapters/${chapterId}/lessons/${lessonId}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      isPublished: true
    })
  });
  const publishLessonData = await publishLessonRes.json() as any;
  if (!publishLessonRes.ok || !publishLessonData.success) {
    console.error('❌ Không xuất bản được bài học:', publishLessonData);
    process.exit(1);
  }
  console.log('✅ Xuất bản bài học thành công!');


  // 8. Xuất bản khóa học (Publish)
  console.log('\n🚀 8. Xuất bản khóa học...');
  const publishRes = await fetch(`${GATEWAY_URL}/course/api/courses/${courseId}/publish`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      thumbnail: 'http://127.0.0.1:8000/media/api/media/file/test-thumbnail.jpeg'
    })
  });
  const publishData = await publishRes.json() as any;
  if (!publishRes.ok || !publishData.success) {
    console.error('❌ Xuất bản khóa học thất bại:', publishData);
    process.exit(1);
  }
  console.log('✅ Xuất bản khóa học thành công!');

  // 9. Kiểm tra lại thông tin công khai của khóa học
  console.log('\n🔍 9. Kiểm tra chi tiết khóa học đã xuất bản...');
  const slug = publishData.data.slug;
  const detailRes = await fetch(`${GATEWAY_URL}/course/api/courses/${slug}`);
  const detailData = await detailRes.json() as any;
  if (!detailRes.ok || !detailData.success) {
    console.error('❌ Không tìm thấy khóa học công khai:', detailData);
    process.exit(1);
  }
  console.log('\n🎉 KẾT QUẢ KIỂM TRA KHÓA HỌC:');
  console.log(`- Tiêu đề: "${detailData.data.title}"`);
  console.log(`- Trạng thái: ${detailData.data.status}`);
  console.log(`- Giá bán: ${detailData.data.price} VND`);
  console.log(`- Số lượng bài học: ${detailData.data.chapters.reduce((acc: number, c: any) => acc + c.lessons.length, 0)} bài học`);

  console.log('\n🌟 KỊCH BẢN THỬ NGHIỆM ĐÃ HOÀN THÀNH THÀNH CÔNG VÀ CHÍNH XÁC!');
}

run().catch((e) => {
  console.error('Fatal error:', e);
  process.exit(1);
});
