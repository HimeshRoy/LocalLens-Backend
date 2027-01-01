import { prisma } from "../../config/prisma.js";
import { uploadImage } from "../../services/cloudinary.service.js";
import type { ServiceResponse } from "../../types/service-response.js";
import { getRelationshipBetween } from "../follow/follow.service.js";
import type {
  RelationshipLabel,
  RelationshipSummary,
} from "../follow/follow.types.js";
import type { UpdateProfileInput } from "./user.types.js";

const DEFAULT_GUEST_RELATIONSHIP: RelationshipSummary = {
  status: "NONE",
  isFollowing: false,
  isRequested: false,
  followsYou: false,
  hasIncomingRequest: false,
  isFriend: false,
  canMessage: false,
};

const countFriendsForUser = async (userId: string): Promise<number> => {
  return prisma.follow.count({
    where: {
      followerId: userId,
      status: "ACCEPTED",
      following: {
        isActive: true,
        following: {
          some: {
            followingId: userId,
            status: "ACCEPTED",
          },
        },
      },
    },
  });
};

export const getMyProfile = async (
  userId: string,
): Promise<ServiceResponse<any>> => {
  const [user, friendsCount, pendingRequestsCount] = await Promise.all([
    prisma.user.findUnique({
      where: {
        id: userId,
        isActive: true,
      },
      select: {
        id: true,
        fullName: true,
        username: true,
        email: true,
        avatar: true,
        bio: true,
        city: true,
        country: true,
        role: true,
        isVerified: true,
        createdAt: true,
        isPrivate: true,
        followersCount: true,
        followingCount: true,
        _count: {
          select: {
            reviews: true,
            favorites: true,
            collections: true,
            places: true,
            businessClaims: true,
          },
        },
      },
    }),
    countFriendsForUser(userId),
    prisma.follow.count({
      where: {
        followingId: userId,
        status: "PENDING",
        follower: { isActive: true },
      },
    }),
  ]);

  if (!user) {
    return {
      success: false,
      message: "User not found",
      data: null,
    };
  }

  return {
    success: true,
    message: "Profile fetched successfully",
    data: {
      ...user,
      friendsCount,
      pendingRequestsCount,
    },
  };
};

export const updateProfile = async (
  userId: string,
  payload: UpdateProfileInput,
): Promise<ServiceResponse<any>> => {
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
      isActive: true,
    },
  });

  if (!user) {
    return {
      success: false,
      message: "User not found",
      data: null,
    };
  }

  if (payload.username) {
    const existingUser = await prisma.user.findFirst({
      where: {
        username: {
          equals: payload.username.trim(),
          mode: "insensitive",
        },
        id: {
          not: userId,
        },
      },
      select: { id: true },
    });

    if (existingUser) {
      return {
        success: false,
        message: "Username already exists",
        data: null,
      };
    }
  }

  const updatedUser = await prisma.user.update({
    where: {
      id: userId,
    },
    data: {
      ...payload,
      ...(payload.username
        ? { username: payload.username.trim().toLowerCase() }
        : {}),
    },
    select: {
      id: true,
      fullName: true,
      username: true,
      email: true,
      avatar: true,
      bio: true,
      city: true,
      country: true,
      role: true,
      isVerified: true,
      isPrivate: true,
      followersCount: true,
      followingCount: true,
      updatedAt: true,
    },
  });

  return {
    success: true,
    message: "Profile updated successfully",
    data: updatedUser,
  };
};

export const uploadAvatar = async (
  userId: string,
  file: Express.Multer.File,
): Promise<ServiceResponse<any>> => {
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
      isActive: true,
    },
  });

  if (!user) {
    return {
      success: false,
      message: "User not found",
      data: null,
    };
  }

  if (!file) {
    return {
      success: false,
      message: "Avatar image is required",
      data: null,
    };
  }

  const { imageUrl } = await uploadImage(file, "locallens/users");

  const updatedUser = await prisma.user.update({
    where: {
      id: userId,
    },
    data: {
      avatar: imageUrl,
    },
    select: {
      id: true,
      fullName: true,
      username: true,
      avatar: true,
    },
  });

  return {
    success: true,
    message: "Avatar uploaded successfully",
    data: updatedUser,
  };
};

export const getPublicProfile = async (
  username: string,
  viewerId: string | null = null,
): Promise<ServiceResponse<any>> => {
  const user = await prisma.user.findFirst({
    where: {
      username: {
        equals: username.trim(),
        mode: "insensitive",
      },
      isActive: true,
    },
    select: {
      id: true,
      fullName: true,
      username: true,
      avatar: true,
      bio: true,
      city: true,
      country: true,
      role: true,
      isVerified: true,
      createdAt: true,
      isPrivate: true,
      followersCount: true,
      followingCount: true,
      _count: {
        select: {
          reviews: { where: { isActive: true } },
          collections: { where: { isPrivate: false } },
          places: { where: { isActive: true } },
        },
      },
    },
  });

  if (!user) {
    return {
      success: false,
      message: "User not found",
      data: null,
    };
  }

  const [relationship, friendsCount] = await Promise.all([
    viewerId
      ? getRelationshipBetween(viewerId, user.id)
      : Promise.resolve(DEFAULT_GUEST_RELATIONSHIP),
    countFriendsForUser(user.id),
  ]);

  const isOwner = viewerId === user.id;
  const canViewContent = !user.isPrivate || isOwner || relationship.isFollowing;

  // Private & not following: return header + relationship so Follow Request works, skip heavy content queries
  if (!canViewContent) {
    return {
      success: true,
      message: "Private profile header fetched",
      data: {
        ...user,
        friendsCount,
        relationship,
        canViewContent: false,
        isLocked: true,
        places: [],
        reviews: [],
        collections: [],
      },
    };
  }

  const [places, reviews, collections] = await Promise.all([
    prisma.place.findMany({
      where: {
        createdById: user.id,
        isActive: true,
      },
      take: 6,
      orderBy: { createdAt: "desc" },
      include: { category: true },
    }),
    prisma.review.findMany({
      where: {
        userId: user.id,
        isActive: true,
      },
      take: 6,
      orderBy: { createdAt: "desc" },
      include: {
        place: {
          select: {
            id: true,
            name: true,
            slug: true,
            coverImage: true,
          },
        },
      },
    }),
    prisma.collection.findMany({
      where: {
        userId: user.id,
        isPrivate: false,
      },
      take: 6,
      orderBy: { updatedAt: "desc" },
      include: {
        places: {
          take: 1,
          include: {
            place: {
              select: {
                coverImage: true,
              },
            },
          },
        },
        _count: {
          select: {
            places: true,
          },
        },
      },
    }),
  ]);

  const formattedCollections = collections.map((collection) => ({
    id: collection.id,
    name: collection.name,
    emoji: collection.emoji,
    description: collection.description,
    placesCount: collection._count.places,
    coverImage: collection.places[0]?.place.coverImage ?? null,
  }));

  return {
    success: true,
    message: "Profile fetched successfully",
    data: {
      ...user,
      friendsCount,
      relationship,
      canViewContent: true,
      isLocked: false,
      places,
      reviews,
      collections: formattedCollections,
    },
  };
};

export const searchUsers = async (
  viewerId: string,
  query: string,
  limit = 15,
): Promise<ServiceResponse<any>> => {
  const q = query.trim();
  if (!q) {
    return { success: true, message: "Users fetched", data: [] };
  }

  const users = await prisma.user.findMany({
    where: {
      isActive: true,
      id: { not: viewerId },
      OR: [
        { username: { contains: q, mode: "insensitive" } },
        { fullName: { contains: q, mode: "insensitive" } },
      ],
    },
    take: limit,
    orderBy: [{ isVerified: "desc" }, { followersCount: "desc" }],
    select: {
      id: true,
      fullName: true,
      username: true,
      avatar: true,
      bio: true,
      isVerified: true,
      isPrivate: true,
      followersCount: true,
      followingCount: true,
    },
  });

  if (users.length === 0) {
    return { success: true, message: "Users fetched", data: [] };
  }

  const ids = users.map((u) => u.id);
  const [outgoingRows, incomingRows] = await Promise.all([
    prisma.follow.findMany({
      where: { followerId: viewerId, followingId: { in: ids } },
      select: { followingId: true, status: true },
    }),
    prisma.follow.findMany({
      where: { followerId: { in: ids }, followingId: viewerId },
      select: { followerId: true, status: true },
    }),
  ]);

  const outMap = new Map(outgoingRows.map((r) => [r.followingId, r.status]));
  const inMap = new Map(incomingRows.map((r) => [r.followerId, r.status]));

  const items = users.map((u) => {
    const outStatus = outMap.get(u.id) ?? null;
    const inStatus = inMap.get(u.id) ?? null;
    const isFollowing = outStatus === "ACCEPTED";
    const isRequested = outStatus === "PENDING";
    const followsYou = inStatus === "ACCEPTED";
    const hasIncomingRequest = inStatus === "PENDING";
    const isFriend = isFollowing && followsYou;

    let status: RelationshipLabel = "NONE";
    if (isFriend) status = "FRIENDS";
    else if (isFollowing) status = "FOLLOWING";
    else if (isRequested) status = "REQUESTED";
    else if (followsYou) status = "FOLLOWS_YOU";

    return {
      ...u,
      relationship: {
        status,
        isFollowing,
        isRequested,
        followsYou,
        hasIncomingRequest,
        isFriend,
        canMessage: isFriend,
      },
    };
  });

  return {
    success: true,
    message: "Users fetched successfully",
    data: items,
  };
};

export const getMyPlaces = async (
  userId: string,
): Promise<ServiceResponse<any>> => {
  const places = await prisma.place.findMany({
    where: {
      createdById: userId,
      isActive: true,
    },
    include: {
      category: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return {
    success: true,
    message: "Places fetched successfully",
    data: places,
  };
};

export const getMyReviews = async (
  userId: string,
): Promise<ServiceResponse<any>> => {
  const reviews = await prisma.review.findMany({
    where: {
      userId,
      isActive: true,
    },
    orderBy: {
      createdAt: "desc",
    },
    include: {
      place: {
        select: {
          id: true,
          name: true,
          coverImage: true,
          city: true,
          averageRating: true,
          slug: true,
          category: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  });

  return {
    success: true,
    message: "Reviews fetched successfully",
    data: reviews,
  };
};

export const getMyCollections = async (
  userId: string,
): Promise<ServiceResponse<any>> => {
  const collections = await prisma.collection.findMany({
    where: {
      userId,
    },
    include: {
      places: {
        take: 1,
        include: {
          place: {
            select: {
              coverImage: true,
            },
          },
        },
      },
      _count: {
        select: {
          places: true,
        },
      },
    },
    orderBy: {
      updatedAt: "desc",
    },
  });

  const formattedCollections = collections.map((collection) => ({
    id: collection.id,
    name: collection.name,
    emoji: collection.emoji,
    description: collection.description,
    isPrivate: collection.isPrivate,
    placesCount: collection._count.places,
    coverImage: collection.places[0]?.place.coverImage ?? null,
    createdAt: collection.createdAt,
    updatedAt: collection.updatedAt,
  }));

  return {
    success: true,
    message: "Collections fetched successfully",
    data: formattedCollections,
  };
};

export const getMyFavorites = async (
  userId: string,
): Promise<ServiceResponse<any>> => {
  const favorites = await prisma.favorite.findMany({
    where: {
      userId,
    },
    orderBy: {
      createdAt: "desc",
    },
    include: {
      place: {
        include: {
          category: {
            select: {
              id: true,
              name: true,
            },
          },
          createdBy: {
            select: {
              id: true,
              fullName: true,
              username: true,
            },
          },
        },
      },
    },
  });

  return {
    success: true,
    message: "Favorite places fetched successfully",
    data: favorites,
  };
};
