import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
} from '@nestjs/common';
import { CommunityService } from './community.service';

@Controller('community')
export class CommunityController {
  constructor(private readonly service: CommunityService) {}

  @Get('overview')
  async getOverview(@Headers('authorization') authorization?: string) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    return this.service.getOverview(uid);
  }

  @Get('directory')
  async getDirectory(@Headers('authorization') authorization?: string) {
    await this.service.verifyUserFromBearer(authorization);
    return this.service.getPublicDirectory();
  }

  @Post('follow/:targetUid')
  async toggleFollow(
    @Headers('authorization') authorization: string,
    @Param('targetUid') targetUid: string,
  ) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    return this.service.toggleFollow(uid, targetUid);
  }

  @Post('posts')
  async sharePost(
    @Headers('authorization') authorization: string,
    @Body() body: any,
  ) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    return this.service.shareWorkoutPost(uid, body);
  }

  @Delete('posts/:postId')
  async deletePost(
    @Headers('authorization') authorization: string,
    @Param('postId') postId: string,
  ) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    return this.service.deletePost(uid, postId);
  }

  @Post('posts/:postId/like')
  async togglePostLike(
    @Headers('authorization') authorization: string,
    @Param('postId') postId: string,
  ) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    return this.service.togglePostLike(uid, postId);
  }

  @Get('posts/:postId/comments')
  async getComments(@Param('postId') postId: string) {
    return this.service.getPostComments(postId);
  }

  @Post('posts/:postId/comments')
  async addComment(
    @Headers('authorization') authorization: string,
    @Param('postId') postId: string,
    @Body() body: any,
  ) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    return this.service.addComment(uid, postId, body);
  }

  @Post('posts/:postId/comments/:commentId/like')
  async toggleCommentLike(
    @Headers('authorization') authorization: string,
    @Param('postId') postId: string,
    @Param('commentId') commentId: string,
  ) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    return this.service.toggleCommentLike(uid, postId, commentId);
  }

  @Delete('posts/:postId/comments/:commentId')
  async deleteComment(
    @Headers('authorization') authorization: string,
    @Param('postId') postId: string,
    @Param('commentId') commentId: string,
  ) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    return this.service.deleteComment(uid, postId, commentId);
  }

  @Get('notifications')
  async getNotifications(@Headers('authorization') authorization?: string) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    return this.service.getNotifications(uid);
  }
}