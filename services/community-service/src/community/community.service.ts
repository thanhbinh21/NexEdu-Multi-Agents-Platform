import { Injectable, HttpStatus, HttpException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { InternalApiService } from '../lib/internal-api.service';
import type { ApiResponse } from '@lms/types';
import { respond } from '../common/http';

type NameMap = Map<string, { name: string; username: string | null; role?: string }>;
type CommunityPostRow = {
  id: string;
  authorId: string;
  content: string;
  imageUrl: string | null;
  parentId: string | null;
  likeCount: number;
  likedByIds: string[];
  replyCount: number;
  createdAt: Date;
  updatedAt: Date;
};

function isAdmin(role?: string): boolean {
  return (role || '').toUpperCase() === 'ADMIN';
}

function decodeCursor(cursor?: string): { createdAt: Date; id: string } | null {
  if (!cursor) return null;
  try {
    const decoded = Buffer.from(cursor, 'base64url').toString('utf-8').split('::');
    if (decoded.length !== 2) return null;
    const createdAt = new Date(decoded[0]);
    if (Number.isNaN(createdAt.getTime())) return null;
    return { createdAt, id: decoded[1] };
  } catch {
    return null;
  }
}

function encodeCursor(post: CommunityPostRow): string {
  return Buffer.from(`${post.createdAt.toISOString()}::${post.id}`).toString('base64url');
}

@Injectable()
export class CommunityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly internalApi: InternalApiService,
  ) {}

  private buildPostResponse(post: CommunityPostRow, nameMap: NameMap, userId: string) {
    return {
      id: post.id,
      content: post.content,
      imageUrl: post.imageUrl,
      parentId: post.parentId,
      likeCount: post.likeCount,
      likedByMe: post.likedByIds.includes(userId),
      isOwner: post.authorId === userId,
      replyCount: post.replyCount,
      createdAt: post.createdAt.toISOString(),
      updatedAt: post.updatedAt.toISOString(),
      author: {
        id: post.authorId,
        displayName: this.internalApi.getDisplayName(post.authorId, nameMap),
        role: nameMap.get(post.authorId)?.role ?? '',
      },
    };
  }

  async listPosts(userId: string, query: { limit: number; cursor?: string }, traceId: string): Promise<ApiResponse<{ posts: any[]; nextCursor: string | null }>> {
    const { limit, cursor } = query;
    const decodedCursor = decodeCursor(cursor);
    const where: any = { parentId: null };

    if (decodedCursor) {
      where.OR = [
        { createdAt: { lt: decodedCursor.createdAt } },
        { createdAt: decodedCursor.createdAt, id: { lt: decodedCursor.id } },
      ];
    }

    const posts = await this.prisma.communityPost.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });

    const hasMore = posts.length > limit;
    if (hasMore) posts.pop();

    const postIds = posts.map((post) => post.id);
    const replies = postIds.length > 0
      ? await this.prisma.communityPost.findMany({
          where: { parentId: { in: postIds } },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        })
      : [];

    const authorIds = [...new Set([...posts, ...replies].map((post) => post.authorId))];
    const nameMap = await this.internalApi.resolveUserNames(authorIds);
    const repliesByPost = new Map<string, CommunityPostRow[]>();
    for (const reply of replies) {
      if (!reply.parentId) continue;
      const current = repliesByPost.get(reply.parentId) ?? [];
      current.push(reply);
      repliesByPost.set(reply.parentId, current);
    }

    const data = posts.map((post) => ({
      ...this.buildPostResponse(post, nameMap, userId),
      comments: (repliesByPost.get(post.id) ?? []).map((reply) => this.buildPostResponse(reply, nameMap, userId)),
      replies: (repliesByPost.get(post.id) ?? []).map((reply) => this.buildPostResponse(reply, nameMap, userId)),
    }));

    return {
      success: true,
      code: 200,
      message: 'OK',
      data: {
        posts: data,
        nextCursor: hasMore && posts.length > 0 ? encodeCursor(posts[posts.length - 1]) : null,
      },
      trace_id: traceId,
    };
  }

  async createPost(userId: string, content: string, imageUrl: string | null | undefined, traceId: string): Promise<ApiResponse<any>> {
    const post = await this.prisma.communityPost.create({
      data: { authorId: userId, content, imageUrl: imageUrl || null },
    });
    const nameMap = await this.internalApi.resolveUserNames([userId]);
    return {
      success: true,
      code: 201,
      message: 'Da dang bai viet',
      data: { ...this.buildPostResponse(post, nameMap, userId), comments: [], replies: [] },
      trace_id: traceId,
    };
  }

  async commentPost(userId: string, postId: string, content: string, imageUrl: string | null | undefined, traceId: string): Promise<ApiResponse<any>> {
    const parent = await this.prisma.communityPost.findUnique({
      where: { id: postId },
      select: { id: true, parentId: true },
    });
    if (!parent || parent.parentId) {
      throw new HttpException(
        { success: false, code: 404, message: 'Khong tim thay bai viet', data: null, trace_id: traceId },
        HttpStatus.NOT_FOUND,
      );
    }

    const [comment] = await this.prisma.$transaction([
      this.prisma.communityPost.create({
        data: { authorId: userId, content, imageUrl: imageUrl || null, parentId: postId },
      }),
      this.prisma.communityPost.update({
        where: { id: postId },
        data: { replyCount: { increment: 1 } },
      }),
    ]);

    const nameMap = await this.internalApi.resolveUserNames([userId]);
    return {
      success: true,
      code: 201,
      message: 'Da gui binh luan',
      data: this.buildPostResponse(comment, nameMap, userId),
      trace_id: traceId,
    };
  }

  async reactPost(userId: string, postId: string, traceId: string): Promise<ApiResponse<any>> {
    const post = await this.prisma.communityPost.findUnique({
      where: { id: postId },
      select: { id: true, likedByIds: true },
    });
    if (!post) {
      throw new HttpException(
        { success: false, code: 404, message: 'Khong tim thay bai viet', data: null, trace_id: traceId },
        HttpStatus.NOT_FOUND,
      );
    }

    const liked = post.likedByIds.includes(userId);
    const likedByIds = liked ? post.likedByIds.filter((id) => id !== userId) : [...post.likedByIds, userId];
    await this.prisma.communityPost.update({
      where: { id: post.id },
      data: { likedByIds, likeCount: likedByIds.length },
    });

    return {
      success: true,
      code: 200,
      message: liked ? 'Da bo thich' : 'Da thich',
      data: { liked: !liked, likeCount: likedByIds.length },
      trace_id: traceId,
    };
  }

  async updatePost(
    userId: string,
    userRole: string,
    postId: string,
    content: string | undefined,
    imageUrl: string | null | undefined,
    traceId: string,
  ): Promise<ApiResponse<any>> {
    const post = await this.prisma.communityPost.findUnique({ where: { id: postId } });
    if (!post) {
      throw new HttpException(
        { success: false, code: 404, message: 'Khong tim thay bai viet', data: null, trace_id: traceId },
        HttpStatus.NOT_FOUND,
      );
    }
    if (post.authorId !== userId && !isAdmin(userRole)) {
      throw new HttpException(
        { success: false, code: 403, message: 'Ban khong co quyen sua bai nay', data: null, trace_id: traceId },
        HttpStatus.FORBIDDEN,
      );
    }

    const updateData: { content?: string; imageUrl?: string | null } = {};
    if (content !== undefined) updateData.content = content;
    if (imageUrl !== undefined) updateData.imageUrl = imageUrl;

    const updated = await this.prisma.communityPost.update({ where: { id: postId }, data: updateData });
    const nameMap = await this.internalApi.resolveUserNames([updated.authorId]);
    return {
      success: true,
      code: 200,
      message: 'Da cap nhat bai viet',
      data: this.buildPostResponse(updated, nameMap, userId),
      trace_id: traceId,
    };
  }

  async deletePost(userId: string, userRole: string, postId: string, traceId: string): Promise<ApiResponse<any>> {
    const post = await this.prisma.communityPost.findUnique({
      where: { id: postId },
      select: { id: true, authorId: true, parentId: true },
    });
    if (!post) {
      throw new HttpException(
        { success: false, code: 404, message: 'Khong tim thay bai viet', data: null, trace_id: traceId },
        HttpStatus.NOT_FOUND,
      );
    }
    if (post.authorId !== userId && !isAdmin(userRole)) {
      throw new HttpException(
        { success: false, code: 403, message: 'Ban khong co quyen xoa bai nay', data: null, trace_id: traceId },
        HttpStatus.FORBIDDEN,
      );
    }

    if (post.parentId) {
      await this.prisma.$transaction([
        this.prisma.communityPost.delete({ where: { id: post.id } }),
        this.prisma.communityPost.update({
          where: { id: post.parentId },
          data: { replyCount: { decrement: 1 } },
        }),
      ]);
    } else {
      await this.prisma.communityPost.delete({ where: { id: post.id } });
    }

    return {
      success: true,
      code: 200,
      message: 'Da xoa bai viet',
      data: { deleted: true },
      trace_id: traceId,
    };
  }
}
