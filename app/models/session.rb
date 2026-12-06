class Session < ApplicationRecord
  # Una sesión (cookie web o token Bearer del móvil) deja de ser válida
  # pasado este tiempo desde que se creó.
  DURACION = 30.days

  belongs_to :user
  has_secure_token :token

  scope :vigentes, -> { where(created_at: DURACION.ago..) }
end
