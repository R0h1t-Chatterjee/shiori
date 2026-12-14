package com.shiori.user;

import java.util.Optional;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByUsername(String username);

    Optional<User> findByEmail(String email);

    @Query(value = "SELECT * FROM users WHERE lower(btrim(email)) = :email LIMIT 1", nativeQuery = true)
    Optional<User> findByNormalizedEmail(@Param("email") String email);

    Optional<User> findById(Long id);

    boolean existsByUsername(String username);

    boolean existsByEmail(String email);

    @Query(value = "SELECT EXISTS (SELECT 1 FROM users WHERE lower(btrim(email)) = :email)", nativeQuery = true)
    boolean existsByNormalizedEmail(@Param("email") String email);
}
