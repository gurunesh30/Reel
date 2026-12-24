-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "screen_format_enum" AS ENUM ('STANDARD', 'IMAX', '3D', 'DOLBY_ATMOS', '4DX', 'SCREENX');

-- CreateEnum
CREATE TYPE "seat_tier_enum" AS ENUM ('STANDARD', 'VIP', 'PREMIUM', 'RECLINER');

-- CreateEnum
CREATE TYPE "age_rating_enum" AS ENUM ('G', 'PG', 'PG_13', 'R', 'NC_17');

-- CreateEnum
CREATE TYPE "booking_status_enum" AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "payment_status_enum" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "payment_method_enum" AS ENUM ('CARD', 'APPLE_PAY', 'GOOGLE_PAY');

-- CreateEnum
CREATE TYPE "user_role_enum" AS ENUM ('USER', 'THEATRE_ADMIN', 'SYSTEM_ADMIN');

-- CreateTable
CREATE TABLE "users" (
    "user_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "role" "user_role_enum" NOT NULL DEFAULT 'USER',
    "city" VARCHAR(100) DEFAULT 'Metropolis',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "theatres" (
    "theatre_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(255) NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "location" VARCHAR(255) NOT NULL,
    "distance_km" DECIMAL(4,1) DEFAULT 0.0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "theatres_pkey" PRIMARY KEY ("theatre_id")
);

-- CreateTable
CREATE TABLE "screens" (
    "screen_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "theatre_id" UUID NOT NULL,
    "screen_name" VARCHAR(100) NOT NULL,
    "format" "screen_format_enum" NOT NULL DEFAULT 'STANDARD',
    "total_seats" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "screens_pkey" PRIMARY KEY ("screen_id")
);

-- CreateTable
CREATE TABLE "seats" (
    "seat_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "screen_id" UUID NOT NULL,
    "row_identifier" VARCHAR(4) NOT NULL,
    "seat_number" INTEGER NOT NULL,
    "seat_tier" "seat_tier_enum" NOT NULL DEFAULT 'STANDARD',
    "price_multiplier" DECIMAL(3,2) NOT NULL DEFAULT 1.00,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seats_pkey" PRIMARY KEY ("seat_id")
);

-- CreateTable
CREATE TABLE "movies" (
    "movie_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "title" VARCHAR(255) NOT NULL,
    "synopsis" TEXT NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "language" VARCHAR(50) NOT NULL DEFAULT 'English',
    "rating" "age_rating_enum" NOT NULL DEFAULT 'PG_13',
    "imdb_rating" DECIMAL(3,1),
    "genres" TEXT[],
    "supported_formats" "screen_format_enum"[] DEFAULT ARRAY['STANDARD']::"screen_format_enum"[],
    "backdrop_url" TEXT,
    "poster_url" TEXT,
    "blurhash" VARCHAR(100),
    "release_date" DATE,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movies_pkey" PRIMARY KEY ("movie_id")
);

-- CreateTable
CREATE TABLE "shows" (
    "show_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "movie_id" UUID NOT NULL,
    "screen_id" UUID NOT NULL,
    "show_date" DATE NOT NULL,
    "start_time" TIME(6) NOT NULL,
    "end_time" TIME(6) NOT NULL,
    "format" "screen_format_enum" NOT NULL,
    "base_price" DECIMAL(10,2) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shows_pkey" PRIMARY KEY ("show_id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "booking_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_reference" VARCHAR(32) NOT NULL,
    "show_id" UUID NOT NULL,
    "user_id" VARCHAR(128) NOT NULL,
    "user_email" VARCHAR(255) NOT NULL,
    "user_name" VARCHAR(255) NOT NULL,
    "subtotal" DECIMAL(10,2) NOT NULL,
    "tax_amount" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "convenience_fee" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "total_amount" DECIMAL(10,2) NOT NULL,
    "status" "booking_status_enum" NOT NULL DEFAULT 'PENDING',
    "qr_code_payload" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("booking_id")
);

-- CreateTable
CREATE TABLE "booking_seats" (
    "booking_seat_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "seat_id" UUID NOT NULL,
    "show_id" UUID NOT NULL,
    "price_paid" DECIMAL(10,2) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_seats_pkey" PRIMARY KEY ("booking_seat_id")
);

-- CreateTable
CREATE TABLE "payments" (
    "payment_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "idempotency_key" VARCHAR(128) NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "payment_method" "payment_method_enum" NOT NULL DEFAULT 'CARD',
    "status" "payment_status_enum" NOT NULL DEFAULT 'PENDING',
    "provider_transaction_id" VARCHAR(255),
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("payment_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uk_users_email" ON "users"("email");

-- CreateIndex
CREATE INDEX "idx_users_role" ON "users"("role");

-- CreateIndex
CREATE INDEX "idx_theatres_city" ON "theatres"("city");

-- CreateIndex
CREATE UNIQUE INDEX "uk_theatre_name_city" ON "theatres"("name", "city");

-- CreateIndex
CREATE INDEX "idx_screens_theatre_id" ON "screens"("theatre_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_theatre_screen" ON "screens"("theatre_id", "screen_name");

-- CreateIndex
CREATE INDEX "idx_seats_screen_id" ON "seats"("screen_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_screen_seat" ON "seats"("screen_id", "row_identifier", "seat_number");

-- CreateIndex
CREATE UNIQUE INDEX "uk_movie_title" ON "movies"("title");

-- CreateIndex
CREATE INDEX "idx_movies_is_active" ON "movies"("is_active");

-- CreateIndex
CREATE INDEX "idx_movies_rating" ON "movies"("rating");

-- CreateIndex
CREATE INDEX "idx_shows_movie_date" ON "shows"("movie_id", "show_date");

-- CreateIndex
CREATE INDEX "idx_shows_screen_date" ON "shows"("screen_id", "show_date");

-- CreateIndex
CREATE INDEX "idx_shows_screen_start_time" ON "shows"("screen_id", "start_time");

-- CreateIndex
CREATE INDEX "idx_shows_date_active" ON "shows"("show_date", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "uk_screen_show_schedule" ON "shows"("screen_id", "show_date", "start_time");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_booking_reference_key" ON "bookings"("booking_reference");

-- CreateIndex
CREATE INDEX "idx_bookings_show_id" ON "bookings"("show_id");

-- CreateIndex
CREATE INDEX "idx_bookings_user_email" ON "bookings"("user_email");

-- CreateIndex
CREATE INDEX "idx_bookings_status" ON "bookings"("status");

-- CreateIndex
CREATE INDEX "idx_bookings_reference" ON "bookings"("booking_reference");

-- CreateIndex
CREATE INDEX "idx_booking_seats_seat_id" ON "booking_seats"("seat_id");

-- CreateIndex
CREATE INDEX "idx_booking_seats_show_id" ON "booking_seats"("show_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_booking_seat" ON "booking_seats"("booking_id", "seat_id");

-- CreateIndex
CREATE UNIQUE INDEX "idx_no_double_booking_active_seat" ON "booking_seats"("show_id", "seat_id");

-- CreateIndex
CREATE UNIQUE INDEX "idx_payments_idempotency_key" ON "payments"("idempotency_key");

-- CreateIndex
CREATE INDEX "idx_payments_booking_id" ON "payments"("booking_id");

-- AddForeignKey
ALTER TABLE "screens" ADD CONSTRAINT "screens_theatre_id_fkey" FOREIGN KEY ("theatre_id") REFERENCES "theatres"("theatre_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seats" ADD CONSTRAINT "seats_screen_id_fkey" FOREIGN KEY ("screen_id") REFERENCES "screens"("screen_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shows" ADD CONSTRAINT "shows_movie_id_fkey" FOREIGN KEY ("movie_id") REFERENCES "movies"("movie_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shows" ADD CONSTRAINT "shows_screen_id_fkey" FOREIGN KEY ("screen_id") REFERENCES "screens"("screen_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_show_id_fkey" FOREIGN KEY ("show_id") REFERENCES "shows"("show_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_seats" ADD CONSTRAINT "booking_seats_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("booking_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_seats" ADD CONSTRAINT "booking_seats_seat_id_fkey" FOREIGN KEY ("seat_id") REFERENCES "seats"("seat_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_seats" ADD CONSTRAINT "booking_seats_show_id_fkey" FOREIGN KEY ("show_id") REFERENCES "shows"("show_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("booking_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Partial index for active/confirmed booking lookups
CREATE INDEX IF NOT EXISTS "idx_bookings_confirmed_show"
ON "bookings" ("show_id", "status")
WHERE "status" = 'CONFIRMED';
