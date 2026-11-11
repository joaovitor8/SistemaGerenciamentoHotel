CREATE TABLE "comprovantes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"numero" integer NOT NULL,
	"tipo" text NOT NULL,
	"reserva_id" uuid NOT NULL,
	"pagamento_id" uuid,
	"dados" jsonb NOT NULL,
	"emitido_por" uuid NOT NULL,
	"emitido_em" timestamp with time zone DEFAULT now() NOT NULL,
	"impressoes" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "comprovantes_numero_unique" UNIQUE("numero")
);
--> statement-breakpoint
CREATE TABLE "contadores" (
	"nome" text PRIMARY KEY NOT NULL,
	"valor" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "comprovantes" ADD CONSTRAINT "comprovantes_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comprovantes" ADD CONSTRAINT "comprovantes_pagamento_id_pagamentos_id_fk" FOREIGN KEY ("pagamento_id") REFERENCES "public"."pagamentos"("id") ON DELETE no action ON UPDATE no action;