CREATE TABLE "hospedes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"cpf" text,
	"passaporte" text,
	"nascimento" date,
	"nacionalidade" text NOT NULL,
	"sexo" text,
	"profissao" text,
	"telefone" text,
	"email" text,
	"cep" text,
	"endereco" text,
	"cidade" text,
	"uf" text,
	"pais" text,
	"procedencia" text,
	"destino" text,
	"anonimizado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "hospedes_cpf_unico" ON "hospedes" USING btree ("cpf") WHERE "hospedes"."cpf" is not null;