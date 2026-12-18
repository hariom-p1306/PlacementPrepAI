
import { auth, currentUser } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

// Existing helper: keeps Clerk profile synchronization behavior.
// Used by AI and other routes that rely on the full user record.
export async function getCurrentDbUser() {
  const { userId } = await auth();

  if (!userId) {
    return null;
  }

  let clerkUser = null;

  try {
    clerkUser = await currentUser();
  } catch (error) {
    console.error("CLERK CURRENT USER ERROR:", error);
  }

  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? null;
  const name = clerkUser?.fullName ?? clerkUser?.username ?? null;

  const updateData: Prisma.UserUpdateInput = {};

  if (name) {
    updateData.name = name;
  }

  if (email) {
    updateData.email = email;
  }

  try {
    return await prisma.user.upsert({
      where: {
        clerkId: userId,
      },
      update: updateData,
      create: {
        clerkId: userId,
        name,
        email,
      },
    });
  } catch (error) {
    console.error("GET CURRENT DB USER ERROR:", error);

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return prisma.user.findUnique({
        where: {
          clerkId: userId,
        },
      });
    }

    throw error;
  }
}

// Optimized helper: returns only the database user ID.
// Existing users skip Clerk profile fetching and unnecessary upsert.
export async function getCurrentDbUserId(): Promise<{ id: string } | null> {
  const { userId } = await auth();

  if (!userId) {
    return null;
  }

  const existingUser = await prisma.user.findUnique({
    where: {
      clerkId: userId,
    },
    select: {
      id: true,
    },
  });

  if (existingUser) {
    return existingUser;
  }

  // First-time user fallback.
  let clerkUser = null;

  try {
    clerkUser = await currentUser();
  } catch (error) {
    console.error("CLERK CURRENT USER ERROR:", error);
  }

  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? null;
  const name = clerkUser?.fullName ?? clerkUser?.username ?? null;

  try {
    return await prisma.user.upsert({
      where: {
        clerkId: userId,
      },
      update: {},
      create: {
        clerkId: userId,
        name,
        email,
      },
      select: {
        id: true,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return prisma.user.findUnique({
        where: {
          clerkId: userId,
        },
        select: {
          id: true,
        },
      });
    }

    throw error;
  }
}
