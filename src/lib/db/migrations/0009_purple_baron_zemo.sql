CREATE TABLE "hospedagem_acompanhantes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospedagem_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"documento" text,
	"nascimento" date
);
--> statement-breakpoint
CREATE TABLE "hospedagens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reserva_id" uuid NOT NULL,
	"checkin_em" timestamp with time zone DEFAULT now() NOT NULL,
	"checkin_por" uuid,
	"checkout_em" timestamp with time zone,
	"checkout_por" uuid,
	CONSTRAINT "hospedagens_reserva_id_unique" UNIQUE("reserva_id")
);
--> statement-breakpoint
ALTER TABLE "hospedagem_acompanhantes" ADD CONSTRAINT "hospedagem_acompanhantes_hospedagem_id_hospedagens_id_fk" FOREIGN KEY ("hospedagem_id") REFERENCES "public"."hospedagens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hospedagens" ADD CONSTRAINT "hospedagens_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE no action ON UPDATE no action;