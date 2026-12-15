-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'LIST_FOLLOW';

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "listId" TEXT;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_listId_fkey" FOREIGN KEY ("listId") REFERENCES "List"("id") ON DELETE CASCADE ON UPDATE CASCADE;

