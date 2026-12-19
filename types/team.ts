/* Espejo de Application/Dtos/Users/TeamDtos.cs del back. */

/** "Office" ya no se asigna: solo llega para quien entró cuando existía ese rol. */
export type TeamAccess = "Admin" | "Office" | "DriverOnly"

export type TeamMember = {
  id: string
  username: string
  email: string
  access: TeamAccess
  /** Camión que maneja; null = no maneja. Va aparte del acceso. */
  truckId: string | null
  truckLicensePlate: string | null
  isMe: boolean
}

export type MyAccess = { access: TeamAccess; drives: boolean }
