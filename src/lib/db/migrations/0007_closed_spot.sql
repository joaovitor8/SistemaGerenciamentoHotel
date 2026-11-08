CREATE TABLE "alocacoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quarto_id" uuid NOT NULL,
	"entrada" date NOT NULL,
	"saida" date NOT NULL,
	"tipo" text NOT NULL,
	"motivo" text,
	"ativa" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "alocacoes_datas" CHECK ("alocacoes"."saida" > "alocacoes"."entrada")
);
--> statement-breakpoint
CREATE TABLE "reserva_noites" (
	"reserva_id" uuid NOT NULL,
	"data" date NOT NULL,
	"valor" integer NOT NULL,
	CONSTRAINT "reserva_noites_reserva_id_data_pk" PRIMARY KEY("reserva_id","data")
);
--> statement-breakpoint
CREATE TABLE "reservas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"titular_id" uuid NOT NULL,
	"quarto_id" uuid NOT NULL,
	"alocacao_id" uuid NOT NULL,
	"entrada" date NOT NULL,
	"saida" date NOT NULL,
	"numero_hospedes" integer NOT NULL,
	"situacao" text NOT NULL,
	"observacoes" text,
	"motivo_encerramento" text,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"encerrada_em" timestamp with time zone,
	CONSTRAINT "reservas_alocacao_id_unique" UNIQUE("alocacao_id"),
	CONSTRAINT "reservas_datas" CHECK ("reservas"."saida" > "reservas"."entrada")
);
--> statement-breakpoint
ALTER TABLE "alocacoes" ADD CONSTRAINT "alocacoes_quarto_id_quartos_id_fk" FOREIGN KEY ("quarto_id") REFERENCES "public"."quartos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reserva_noites" ADD CONSTRAINT "reserva_noites_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_titular_id_hospedes_id_fk" FOREIGN KEY ("titular_id") REFERENCES "public"."hospedes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_quarto_id_quartos_id_fk" FOREIGN KEY ("quarto_id") REFERENCES "public"."quartos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_alocacao_id_alocacoes_id_fk" FOREIGN KEY ("alocacao_id") REFERENCES "public"."alocacoes"("id") ON DELETE no action ON UPDATE no action;