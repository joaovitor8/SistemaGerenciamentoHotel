CREATE TABLE "categorias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"capacidade" integer NOT NULL,
	"valor_base" integer NOT NULL,
	"ativa" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categorias_nome_unique" UNIQUE("nome")
);
--> statement-breakpoint
CREATE TABLE "quartos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"numero" text NOT NULL,
	"categoria_id" uuid NOT NULL,
	"situacao" text DEFAULT 'livre' NOT NULL,
	"codigo_qr" text NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quartos_numero_unique" UNIQUE("numero"),
	CONSTRAINT "quartos_codigo_qr_unique" UNIQUE("codigo_qr")
);
--> statement-breakpoint
ALTER TABLE "quartos" ADD CONSTRAINT "quartos_categoria_id_categorias_id_fk" FOREIGN KEY ("categoria_id") REFERENCES "public"."categorias"("id") ON DELETE no action ON UPDATE no action;