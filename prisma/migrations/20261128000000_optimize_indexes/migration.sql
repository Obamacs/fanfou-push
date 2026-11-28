-- Drop redundant or low-selectivity indexes
DROP INDEX IF EXISTS "User_city_idx";
DROP INDEX IF EXISTS "QuestionnaireAnswer_userId_idx";
DROP INDEX IF EXISTS "Event_matchId_idx";
DROP INDEX IF EXISTS "EventAttendance_userId_idx";
DROP INDEX IF EXISTS "DirectMessage_senderId_idx";
DROP INDEX IF EXISTS "DirectMessage_receiverId_idx";
DROP INDEX IF EXISTS "DirectMessage_isRead_idx";
DROP INDEX IF EXISTS "Rating_eventId_idx";
DROP INDEX IF EXISTS "EventReview_eventId_idx";
DROP INDEX IF EXISTS "InviteCode_ownerId_idx";
DROP INDEX IF EXISTS "InviteCode_code_idx";
DROP INDEX IF EXISTS "FreeCoupon_userId_idx";
DROP INDEX IF EXISTS "FreeCoupon_code_idx";
DROP INDEX IF EXISTS "WebhookEvent_provider_idx";
DROP INDEX IF EXISTS "ReservationOrder_orderCode_idx";

-- Add missing FK & composite indexes for hot query paths
CREATE INDEX IF NOT EXISTS "User_createdAt_idx" ON "User"("createdAt");
CREATE INDEX IF NOT EXISTS "Account_userId_idx" ON "Account"("userId");
CREATE INDEX IF NOT EXISTS "Session_userId_idx" ON "Session"("userId");
CREATE INDEX IF NOT EXISTS "UserInterest_interestId_idx" ON "UserInterest"("interestId");
CREATE INDEX IF NOT EXISTS "QuestionnaireAnswer_questionId_idx" ON "QuestionnaireAnswer"("questionId");
CREATE INDEX IF NOT EXISTS "Event_status_date_idx" ON "Event"("status", "date");
CREATE INDEX IF NOT EXISTS "Event_type_status_date_idx" ON "Event"("type", "status", "date");
CREATE INDEX IF NOT EXISTS "Event_createdAt_idx" ON "Event"("createdAt");
CREATE INDEX IF NOT EXISTS "EventAttendance_userId_status_idx" ON "EventAttendance"("userId", "status");
CREATE INDEX IF NOT EXISTS "EventAttendance_eventId_status_joinedAt_idx" ON "EventAttendance"("eventId", "status", "joinedAt");
CREATE INDEX IF NOT EXISTS "DirectMessage_senderId_receiverId_createdAt_idx" ON "DirectMessage"("senderId", "receiverId", "createdAt");
CREATE INDEX IF NOT EXISTS "DirectMessage_receiverId_senderId_createdAt_idx" ON "DirectMessage"("receiverId", "senderId", "createdAt");
CREATE INDEX IF NOT EXISTS "Rating_raterId_ratedUserId_score_idx" ON "Rating"("raterId", "ratedUserId", "score");
CREATE INDEX IF NOT EXISTS "EventReview_eventId_createdAt_idx" ON "EventReview"("eventId", "createdAt");
CREATE INDEX IF NOT EXISTS "InviteCode_ownerId_isActive_idx" ON "InviteCode"("ownerId", "isActive");
CREATE INDEX IF NOT EXISTS "ReservationOrder_eventId_userId_status_idx" ON "ReservationOrder"("eventId", "userId", "status");
CREATE INDEX IF NOT EXISTS "ReservationOrder_eventId_status_idx" ON "ReservationOrder"("eventId", "status");
CREATE INDEX IF NOT EXISTS "ReservationOrder_status_createdAt_idx" ON "ReservationOrder"("status", "createdAt");
