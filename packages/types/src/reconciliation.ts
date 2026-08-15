export interface OrderRecord {
  id: string;
  userId: string;
  courseId: string;
  status: string;
}

export interface EnrollmentRecord {
  id: string;
  orderId: string;
  userId: string;
  courseId: string;
}

export interface ReconciliationMissingItem {
  orderId: string;
  userId: string;
  courseId: string;
}

export interface ReconciliationMismatchItem {
  orderId: string;
  expectedUserId: string;
  actualUserId: string;
  expectedCourseId: string;
  actualCourseId: string;
}

export interface ReconciliationReport {
  totalCompletedOrders: number;
  totalMatched: number;
  missingEnrollments: ReconciliationMissingItem[];
  mismatches: ReconciliationMismatchItem[];
  isClean: boolean;
}

export function reconcilePaymentAndEnrollments(
  orders: OrderRecord[],
  enrollments: EnrollmentRecord[],
): ReconciliationReport {
  const completedOrders = orders.filter((o) => o.status === 'COMPLETED');
  const enrollmentMap = new Map<string, EnrollmentRecord>();
  for (const enr of enrollments) {
    enrollmentMap.set(enr.orderId, enr);
  }

  const missingEnrollments: ReconciliationMissingItem[] = [];
  const mismatches: ReconciliationMismatchItem[] = [];
  let totalMatched = 0;

  for (const order of completedOrders) {
    const matchingEnr = enrollmentMap.get(order.id);
    if (!matchingEnr) {
      missingEnrollments.push({
        orderId: order.id,
        userId: order.userId,
        courseId: order.courseId,
      });
    } else {
      const userMismatch = matchingEnr.userId !== order.userId;
      const courseMismatch = matchingEnr.courseId !== order.courseId;

      if (userMismatch || courseMismatch) {
        mismatches.push({
          orderId: order.id,
          expectedUserId: order.userId,
          actualUserId: matchingEnr.userId,
          expectedCourseId: order.courseId,
          actualCourseId: matchingEnr.courseId,
        });
      } else {
        totalMatched++;
      }
    }
  }

  return {
    totalCompletedOrders: completedOrders.length,
    totalMatched,
    missingEnrollments,
    mismatches,
    isClean: missingEnrollments.length === 0 && mismatches.length === 0,
  };
}
