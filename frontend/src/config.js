export const services = [
  {
    "name": "animal",
    "title": "Animal Service",
    "port": 8001,
    "resources": [
      {
        "name": "animals",
        "fields": [
          {
            "name": "name",
            "type": "string",
            "example": "Luna"
          },
          {
            "name": "species",
            "type": "string",
            "example": "Dog"
          },
          {
            "name": "breedId",
            "type": "string",
            "example": "",
            "relation": "animal/breeds"
          },
          {
            "name": "status",
            "type": "string",
            "example": "available"
          },
          {
            "name": "description",
            "type": "string",
            "example": "Friendly and playful"
          }
        ],
        "related": "applications"
      },
      {
        "name": "breeds",
        "fields": [
          {
            "name": "name",
            "type": "string",
            "example": "Mixed breed"
          },
          {
            "name": "species",
            "type": "string",
            "example": "Dog"
          }
        ]
      }
    ]
  },
  {
    "name": "medical",
    "title": "Medical Service",
    "port": 8002,
    "resources": [
      {
        "name": "vaccinations",
        "fields": [
          {
            "name": "animalId",
            "type": "string",
            "example": "",
            "relation": "animal/animals"
          },
          {
            "name": "name",
            "type": "string",
            "example": "Rabies"
          },
          {
            "name": "date",
            "type": "string",
            "example": "2026-12-01"
          }
        ],
        "related": "applications"
      },
      {
        "name": "treatments",
        "fields": [
          {
            "name": "animalId",
            "type": "string",
            "example": "",
            "relation": "animal/animals"
          },
          {
            "name": "description",
            "type": "string",
            "example": "Routine examination"
          },
          {
            "name": "date",
            "type": "string",
            "example": "2026-12-01"
          }
        ]
      }
    ]
  },
  {
    "name": "shelter",
    "title": "Shelter Service",
    "port": 8003,
    "resources": [
      {
        "name": "shelters",
        "fields": [
          {
            "name": "name",
            "type": "string",
            "example": "Happy Paws"
          },
          {
            "name": "address",
            "type": "string",
            "example": "Maribor"
          },
          {
            "name": "capacity",
            "type": "integer",
            "example": 20
          }
        ],
        "related": "appointments"
      },
      {
        "name": "kennels",
        "fields": [
          {
            "name": "shelterId",
            "type": "string",
            "example": "",
            "relation": "shelter/shelters"
          },
          {
            "name": "name",
            "type": "string",
            "example": "Kennel A"
          },
          {
            "name": "capacity",
            "type": "integer",
            "example": 4
          }
        ]
      }
    ]
  },
  {
    "name": "user",
    "title": "User Service",
    "port": 8004,
    "resources": [
      {
        "name": "users",
        "fields": [
          {
            "name": "name",
            "type": "string",
            "example": "Alex"
          },
          {
            "name": "email",
            "type": "string",
            "example": "alex@example.com"
          }
        ]
      },
      {
        "name": "preferences",
        "fields": [
          {
            "name": "userId",
            "type": "string",
            "example": "",
            "relation": "user/users"
          },
          {
            "name": "shelterId",
            "type": "string",
            "example": "",
            "relation": "shelter/shelters"
          },
          {
            "name": "species",
            "type": "string",
            "example": "Dog"
          }
        ],
        "related": "shelter"
      }
    ]
  },
  {
    "name": "adoption",
    "title": "Adoption Service",
    "port": 8005,
    "resources": [
      {
        "name": "applications",
        "fields": [
          {
            "name": "animalId",
            "type": "string",
            "example": "",
            "relation": "animal/animals"
          },
          {
            "name": "userId",
            "type": "string",
            "example": "",
            "relation": "user/users"
          },
          {
            "name": "status",
            "type": "string",
            "example": "pending"
          },
          {
            "name": "reason",
            "type": "string",
            "example": "I can provide a loving home"
          }
        ],
        "related": "animal"
      },
      {
        "name": "adoptions",
        "fields": [
          {
            "name": "applicationId",
            "type": "string",
            "example": "",
            "relation": "adoption/applications"
          },
          {
            "name": "animalId",
            "type": "string",
            "example": "",
            "relation": "animal/animals"
          },
          {
            "name": "date",
            "type": "string",
            "example": "2026-12-01"
          }
        ]
      }
    ]
  },
  {
    "name": "visit",
    "title": "Visit Service",
    "port": 8006,
    "resources": [
      {
        "name": "appointments",
        "fields": [
          {
            "name": "userId",
            "type": "string",
            "example": "",
            "relation": "user/users"
          },
          {
            "name": "shelterId",
            "type": "string",
            "example": "",
            "relation": "shelter/shelters"
          },
          {
            "name": "slotId",
            "type": "string",
            "example": "",
            "relation": "visit/slots"
          },
          {
            "name": "status",
            "type": "string",
            "example": "booked"
          }
        ],
        "related": "shelter"
      },
      {
        "name": "slots",
        "fields": [
          {
            "name": "shelterId",
            "type": "string",
            "example": "",
            "relation": "shelter/shelters"
          },
          {
            "name": "date",
            "type": "string",
            "example": "2026-12-01"
          },
          {
            "name": "time",
            "type": "string",
            "example": "10:00"
          }
        ]
      }
    ]
  }
];
