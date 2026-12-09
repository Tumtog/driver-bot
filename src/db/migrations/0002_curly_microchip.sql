CREATE TABLE "rent_days_off" (
	"user_id" integer NOT NULL,
	"date" date NOT NULL,
	CONSTRAINT "rent_days_off_user_id_date_pk" PRIMARY KEY("user_id","date")
);
--> statement-breakpoint
ALTER TABLE "rent_rates" ADD COLUMN "weekdays" smallint DEFAULT 127 NOT NULL;--> statement-breakpoint
ALTER TABLE "rent_days_off" ADD CONSTRAINT "rent_days_off_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;