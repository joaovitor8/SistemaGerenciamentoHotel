CREATE TABLE "temporada_valores" (
	"temporada_id" uuid NOT NULL,
	"categoria_id" uuid NOT NULL,
	"valor" integer NOT NULL,
	CONSTRAINT "temporada_valores_temporada_id_categoria_id_pk" PRIMARY KEY("temporada_id","categoria_id")
);
--> statement-breakpoint
CREATE TABLE "temporadas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"inicio" date NOT NULL,
	"fim" date NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "temporadas_datas" CHECK ("temporadas"."fim" >= "temporadas"."inicio")
);
--> statement-breakpoint
ALTER TABLE "temporada_valores" ADD CONSTRAINT "temporada_valores_temporada_id_temporadas_id_fk" FOREIGN KEY ("temporada_id") REFERENCES "public"."temporadas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temporada_valores" ADD CONSTRAINT "temporada_valores_categoria_id_categorias_id_fk" FOREIGN KEY ("categoria_id") REFERENCES "public"."categorias"("id") ON DELETE no action ON UPDATE no action;