CREATE TABLE "despesa_categorias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	CONSTRAINT "despesa_categorias_nome_unique" UNIQUE("nome")
);
--> statement-breakpoint
CREATE TABLE "despesas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"categoria_id" uuid NOT NULL,
	"descricao" text NOT NULL,
	"valor" integer NOT NULL,
	"data" date NOT NULL,
	"situacao" text NOT NULL,
	"forma" text,
	"do_caixa" boolean DEFAULT false NOT NULL,
	"turno_id" uuid,
	"paga_em" timestamp with time zone,
	"autor_id" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conta_lancamentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reserva_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"descricao" text NOT NULL,
	"valor" integer NOT NULL,
	"autor_id" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pagamentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reserva_id" uuid NOT NULL,
	"forma" text NOT NULL,
	"valor" integer NOT NULL,
	"autorizacao" text,
	"parcelas" integer,
	"taxa_bp" integer,
	"turno_id" uuid,
	"estorno_de_id" uuid,
	"motivo" text,
	"chave_idempotencia" text NOT NULL,
	"autor_id" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pagamentos_chave_unica" UNIQUE("reserva_id","chave_idempotencia")
);
--> statement-breakpoint
CREATE TABLE "parcelas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pagamento_id" uuid NOT NULL,
	"numero" integer NOT NULL,
	"bruto" integer NOT NULL,
	"liquido" integer NOT NULL,
	"prevista" date NOT NULL,
	"situacao" text DEFAULT 'pendente' NOT NULL,
	"recebida_em" date
);
--> statement-breakpoint
ALTER TABLE "despesas" ADD CONSTRAINT "despesas_categoria_id_despesa_categorias_id_fk" FOREIGN KEY ("categoria_id") REFERENCES "public"."despesa_categorias"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "despesas" ADD CONSTRAINT "despesas_turno_id_caixa_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."caixa_turnos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conta_lancamentos" ADD CONSTRAINT "conta_lancamentos_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagamentos" ADD CONSTRAINT "pagamentos_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagamentos" ADD CONSTRAINT "pagamentos_turno_id_caixa_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."caixa_turnos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagamentos" ADD CONSTRAINT "pagamentos_estorno_de_id_pagamentos_id_fk" FOREIGN KEY ("estorno_de_id") REFERENCES "public"."pagamentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parcelas" ADD CONSTRAINT "parcelas_pagamento_id_pagamentos_id_fk" FOREIGN KEY ("pagamento_id") REFERENCES "public"."pagamentos"("id") ON DELETE no action ON UPDATE no action;