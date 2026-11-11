CREATE TABLE "caixa_movimentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"turno_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"valor" integer NOT NULL,
	"motivo" text,
	"autor_id" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "caixa_turnos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aberto_por" uuid NOT NULL,
	"aberto_em" timestamp with time zone DEFAULT now() NOT NULL,
	"valor_inicial" integer NOT NULL,
	"fechado_por" uuid,
	"fechado_em" timestamp with time zone,
	"valor_esperado" integer,
	"valor_contado" integer,
	"diferenca" integer
);
--> statement-breakpoint
ALTER TABLE "caixa_movimentos" ADD CONSTRAINT "caixa_movimentos_turno_id_caixa_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."caixa_turnos"("id") ON DELETE no action ON UPDATE no action;