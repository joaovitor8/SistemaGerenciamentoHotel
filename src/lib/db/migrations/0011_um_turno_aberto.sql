-- Só um turno de caixa aberto por vez no hotel.
CREATE UNIQUE INDEX "caixa_um_turno_aberto" ON "caixa_turnos" ((true)) WHERE "fechado_em" IS NULL;
