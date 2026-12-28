-- Draft only: Better Auth v1.7.32 core schema. No OAuth plugins or production signup.
CREATE TABLE "auth_user" (
 "id" text PRIMARY KEY, "name" text NOT NULL, "email" text UNIQUE NOT NULL,
 "emailVerified" boolean NOT NULL DEFAULT false, "image" text,
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp(3) NOT NULL
);
CREATE TABLE "auth_session" (
 "id" text PRIMARY KEY, "expiresAt" timestamp(3) NOT NULL, "token" text UNIQUE NOT NULL,
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp(3) NOT NULL,
 "ipAddress" text, "userAgent" text, "userId" text NOT NULL REFERENCES "auth_user"("id") ON DELETE CASCADE
);
CREATE INDEX ON "auth_session"("userId");
CREATE TABLE "auth_account" (
 "id" text PRIMARY KEY, "accountId" text NOT NULL, "providerId" text NOT NULL,
 "userId" text NOT NULL REFERENCES "auth_user"("id") ON DELETE CASCADE,
 "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamp(3),
 "refreshTokenExpiresAt" timestamp(3), "scope" text, "password" text,
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp(3) NOT NULL,
 UNIQUE("providerId","accountId")
);
CREATE INDEX ON "auth_account"("userId");
CREATE TABLE "auth_verification" (
 "id" text PRIMARY KEY, "identifier" text NOT NULL, "value" text NOT NULL, "expiresAt" timestamp(3) NOT NULL,
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp(3) NOT NULL
);
CREATE INDEX ON "auth_verification"("identifier");
CREATE TABLE "MemberAuthQuota" (
 "key" text NOT NULL, "day" date NOT NULL, "used" integer NOT NULL CHECK ("used">0), PRIMARY KEY ("key","day")
);
CREATE TABLE "auth_rate_limit" (
 "id" text PRIMARY KEY, "key" text UNIQUE NOT NULL, "count" integer NOT NULL, "lastRequest" bigint NOT NULL
);
