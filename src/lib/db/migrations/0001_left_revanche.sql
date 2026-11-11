CREATE TABLE "hotel" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"nome" text DEFAULT '' NOT NULL,
	"documento" text DEFAULT '' NOT NULL,
	"telefone" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"endereco" text DEFAULT '' NOT NULL,
	"horario_checkin" text DEFAULT '14:00' NOT NULL,
	"horario_checkout" text DEFAULT '12:00' NOT NULL,
	"regras" text DEFAULT '' NOT NULL,
	"wifi_rede" text DEFAULT '' NOT NULL,
	"wifi_senha" text DEFAULT '' NOT NULL,
	"prazo_guarda_anos" integer DEFAULT 5 NOT NULL,
	CONSTRAINT "hotel_linha_unica" CHECK ("hotel"."id" = 1)
);
