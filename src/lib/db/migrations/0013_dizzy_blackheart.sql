CREATE TABLE "links_hospede" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reserva_id" uuid NOT NULL,
	"token" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"revogado_em" timestamp with time zone,
	CONSTRAINT "links_hospede_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "links_hospede" ADD CONSTRAINT "links_hospede_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "links_um_ativo_por_reserva" ON "links_hospede" USING btree ("reserva_id") WHERE "links_hospede"."revogado_em" is null;